import { PIN } from './pin.js'
import { cacheDirFor } from './paths.js'
import { acquireInstall } from './install.js'
import { parseManifest, samePin } from './manifest.js'

const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000
const MIN_INTERVAL_MS = 60 * 1000
const MAX_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000
const MANIFEST_TIMEOUT_MS = 15_000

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
  const manifestUrl = typeof config.source?.manifestUrl === 'string' ? config.source.manifestUrl : ''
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

  async function check({ force = false } = {}) {
    if (manifestUrl === '') return { result: 'no-manifest' }
    if (state.checking) return { result: 'busy' }
    if (!force && Date.now() - state.lastCheck < intervalMs) return { result: 'skipped' }

    state.checking = true
    try {
      const response = await fetchImpl(manifestUrl, {
        headers: { accept: 'application/json' },
        redirect: 'follow',
        signal: AbortSignal.timeout(MANIFEST_TIMEOUT_MS),
      })
      if (!response.ok) throw new Error(`manifest HTTP ${response.status}`)
      const manifest = parseManifest(await response.json(), { repository: bundledPin.repository })
      state.lastCheck = Date.now()
      state.error = null
      if (samePin(manifest, state.pin)) return { result: 'current', commit: manifest.commit }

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
      return { result: 'updated', commit: manifest.commit }
    } catch (error) {
      state.lastCheck = Date.now()
      state.error = error instanceof Error ? error.message : String(error)
      log?.warn?.(`dotnet-agent-skills: manifest check failed: ${state.error}`)
      return { result: 'failed', error: state.error }
    } finally {
      state.checking = false
    }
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
        manifestUrl,
      }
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
