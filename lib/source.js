import { PIN } from './pin.js'
import { cacheDirFor, defaultManifestPath, manifestStateFile } from './paths.js'
import { acquireInstall } from './install.js'
import { parseManifest, samePin } from './manifest.js'

const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000
const MIN_INTERVAL_MS = 60 * 1000
const MAX_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000
const MANIFEST_TIMEOUT_MS = 15_000
/** After a failed check, retry sooner than the regular interval. */
const FAILURE_RETRY_MS = 15 * 60 * 1000

/** One shared source per plugin process, so 16 rows trigger at most one check. */
const shared = new Map()

/**
 * The active skill source of every row.
 *
 * Rows start on the bundled pin, which is already verified and cached, so the
 * first catalog never waits for the network. When `source.manifestUrl` is
 * configured a background check may find a newer upstream commit, verify and
 * publish it, swap the active directory, and notify the rows so the skill
 * catalog is refreshed once.
 */
export function acquireSource(options) {
  const key = options.key ?? 'default'
  let source = shared.get(key)
  if (source === undefined) {
    source = createSource(key, options)
    shared.set(key, source)
  }
  source.merge(options.config)
  source.refs += 1
  return source
}

function createSource(key, options) {
  const {
    profile,
    config = {},
    fs,
    fetchImpl,
    log,
    bundledPin = PIN,
    acquireInstallImpl = acquireInstall,
  } = options
  const settings = {
    manifestUrl: typeof config.source?.manifestUrl === 'string' ? config.source.manifestUrl : '',
    manifestPath: typeof config.source?.manifestPath === 'string' ? config.source.manifestPath : '',
  }
  const intervalMs = clamp(config.source?.checkIntervalMs, DEFAULT_INTERVAL_MS)
  const mirrors = mirrorsOf(config)
  const timeoutMs = config.source?.timeoutMs
  const maxArchiveBytes = config.source?.maxArchiveBytes

  const listeners = new Set()
  const installs = []
  const state = {
    pin: bundledPin,
    directory: cacheDirFor(bundledPin, process.env, profile),
    origin: 'bundled',
    lastCheck: 0,
    error: null,
    checking: false,
  }

  function installFor(pin) {
    const directory = cacheDirFor(pin, process.env, profile)
    const install = acquireInstallImpl(pin, {
      directory,
      fs,
      fetchImpl,
      urls: mirrors,
      timeoutMs,
      maxArchiveBytes,
      log,
    })
    installs.push(install)
    install.start()
    return { install, directory }
  }

  const base = installFor(bundledPin)
  state.directory = base.directory
  let activeInstall = base.install

  async function hasChannel() {
    if (settings.manifestPath !== '' || settings.manifestUrl !== '') return true
    return fs.exists(defaultManifestPath())
  }

  async function loadManifest() {
    if (settings.manifestPath !== '') {
      return JSON.parse(await fs.readFile(settings.manifestPath))
    }
    const local = defaultManifestPath()
    if (await fs.exists(local)) {
      return JSON.parse(await fs.readFile(local))
    }
    const response = await fetchImpl(settings.manifestUrl, {
      headers: { accept: 'application/json' },
      redirect: 'follow',
      signal: AbortSignal.timeout(MANIFEST_TIMEOUT_MS),
    })
    if (!response.ok) throw new Error(`manifest HTTP ${response.status}`)
    return response.json()
  }

  // Diagnostics only: a failed write never affects the update path.
  async function persistState() {
    try {
      if (typeof fs.writeFile !== 'function') return
      const file = manifestStateFile()
      const directory = file.slice(0, Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\')))
      await fs.mkdir?.(directory)
      await fs.writeFile(
        file,
        `${JSON.stringify(
          {
            channel: settings.manifestUrl || (settings.manifestPath === '' ? 'default-manifest-file' : `file:${settings.manifestPath}`),
            origin: state.origin,
            commit: state.pin.commit,
            sha256: state.pin.sha256,
            checkedAt: state.lastCheck === 0 ? null : new Date(state.lastCheck).toISOString(),
            error: state.error,
          },
          null,
          2,
        )}\n`,
      )
    } catch {
      // A diagnostic file is best effort.
    }
  }

  async function check({ force = false } = {}) {
    if (!(await hasChannel())) return { result: 'no-manifest' }
    if (state.checking) return { result: 'busy' }
    const wait = state.error === null ? intervalMs : Math.min(intervalMs, FAILURE_RETRY_MS)
    if (!force && Date.now() - state.lastCheck < wait) return { result: 'skipped' }

    state.checking = true
    try {
      const manifest = parseManifest(await loadManifest(), { repository: bundledPin.repository })
      state.lastCheck = Date.now()
      state.error = null
      if (samePin(manifest, state.pin)) {
        await persistState()
        return { result: 'current', commit: manifest.commit }
      }

      const next = installFor(manifest)
      await waitForInstalled(next.install)
      state.pin = manifest
      state.directory = next.directory
      state.origin = 'manifest'
      activeInstall = next.install
      for (const listener of listeners) {
        try {
          listener()
        } catch {
          // A consumer's listener must not break the swap.
        }
      }
      log?.info?.(`dotnet-agent-skills: skills updated to ${manifest.commit.slice(0, 12)}`)
      await persistState()
      return { result: 'updated', commit: manifest.commit }
    } catch (error) {
      state.lastCheck = Date.now()
      state.error = error instanceof Error ? error.message : String(error)
      log?.warn?.(`dotnet-agent-skills: manifest check failed: ${state.error}`)
      await persistState()
      return { result: 'failed', error: state.error }
    } finally {
      state.checking = false
    }
  }

  // A row event is not the only trigger: a long-running Host checks on its own,
  // so a machine that stays open still follows upstream. `unref` keeps the
  // timer from holding the process open on its own.
  let timer
  if (typeof setInterval === 'function') {
    timer = setInterval(() => {
      void check()
    }, Math.min(intervalMs, FAILURE_RETRY_MS))
    timer.unref?.()
  }

  const source = {
    refs: 1,
    key,
    get directory() {
      return state.directory
    },
    get snapshot() {
      return {
        origin: state.origin,
        repository: state.pin.repository,
        commit: state.pin.commit,
        sha256: state.pin.sha256,
        bytes: state.pin.bytes,
        files: state.pin.files,
        directory: state.directory,
        state: activeInstall.state,
        installError: activeInstall.error instanceof Error ? activeInstall.error.message : null,
        error: state.error,
        checking: state.checking,
        checkedAt: state.lastCheck === 0 ? null : new Date(state.lastCheck).toISOString(),
        manifestUrl: settings.manifestUrl || (settings.manifestPath === '' ? '' : `file:${settings.manifestPath}`),
      }
    },
    /** Any row may declare the channel; the first non-empty declaration wins. */
    merge(next = {}) {
      const url = typeof next.source?.manifestUrl === 'string' ? next.source.manifestUrl : ''
      const path = typeof next.source?.manifestPath === 'string' ? next.source.manifestPath : ''
      if (url !== '' && settings.manifestUrl === '') settings.manifestUrl = url
      if (path !== '' && settings.manifestPath === '') settings.manifestPath = path
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    retry() {
      for (const install of installs) install.retry()
    },
    check,
    release() {
      source.refs -= 1
      if (source.refs > 0) return
      if (timer !== undefined) clearInterval(timer)
      shared.delete(key)
      for (const install of installs) install.release()
    },
  }
  return source
}

function waitForInstalled(install) {
  return new Promise((resolve, reject) => {
    const off = install.subscribe((status, error) => {
      off()
      if (status === 'ready') resolve()
      else reject(error instanceof Error ? error : new Error('the download failed'))
    })
  })
}

function mirrorsOf(config) {
  const configured = config.source?.mirrors ?? config.mirrors
  if (!Array.isArray(configured)) return []
  return configured.filter((url) => typeof url === 'string' && /^https?:\/\//.test(url))
}

function clamp(value, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(MAX_INTERVAL_MS, Math.max(MIN_INTERVAL_MS, Math.trunc(number)))
}
