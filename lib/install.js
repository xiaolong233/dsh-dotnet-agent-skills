import { readFileSync } from 'node:fs'
import { digestFiles } from './digest.js'
import { readArchive, stripArchiveRoot } from './tar.js'
import { isKeptPath, selectFiles } from './selection.js'

const DEFAULT_URLS = ['https://codeload.github.com']
const DEFAULT_TIMEOUT_MS = 120_000
const DEFAULT_MAX_ARCHIVE_BYTES = 32 * 1024 * 1024

/** @typedef {'idle' | 'downloading' | 'ready' | 'failed'} InstallState */

const entries = new Map()

function keyOf(pin) {
  return `${pin.repository}@${pin.commit}`
}

function createEntry(pin, options) {
  const listeners = new Set()
  const entry = {
    directory: options.directory,
    state: /** @type {InstallState} */ ('idle'),
    error: null,
    refs: 0,
    startPromise: null,
    start() {
      if (entry.startPromise || entry.state === 'ready') return
      entry.state = 'downloading'
      entry.startPromise = run(pin, options)
        .then(() => {
          entry.state = 'ready'
          entry.error = null
        })
        .catch((error) => {
          entry.state = 'failed'
          entry.error = error
          options.onError?.(error)
        })
        .finally(() => {
          for (const listener of listeners) {
            try {
              listener(entry.state, entry.error)
            } catch {
              // A consumer's listener must not fail the download.
            }
          }
          listeners.clear()
        })
    },
    retry() {
      if (entry.state !== 'failed') return
      entry.startPromise = null
      entry.state = 'idle'
      entry.start()
    },
    subscribe(listener) {
      if (entry.state === 'ready' || entry.state === 'failed') {
        queueMicrotask(() => listener(entry.state, entry.error))
        return () => {}
      }
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
  return entry
}

/**
 * Acquire the shared install for one pin. Every row of the bundle calls this;
 * the first caller starts the download and the last release drops the entry.
 */
export function acquireInstall(pin, options) {
  const key = keyOf(pin)
  let entry = entries.get(key)
  if (!entry) {
    entry = createEntry(pin, options)
    entries.set(key, entry)
  }
  entry.refs += 1
  let released = false
  return {
    directory: entry.directory,
    get state() {
      return entry.state
    },
    get error() {
      return entry.error
    },
    start: () => entry.start(),
    retry: () => entry.retry(),
    subscribe: (listener) => entry.subscribe(listener),
    release() {
      if (released) return
      released = true
      entry.refs -= 1
      if (entry.refs <= 0) entries.delete(key)
    },
  }
}

async function run(pin, options) {
  const { directory, fs, fetchImpl, urls, timeoutMs, maxArchiveBytes, log } = options
  if (await fs.exists(directory)) return

  const archiveUrlBase = urls.length > 0 ? urls : DEFAULT_URLS
  const archiveUrl = `${archiveUrlBase[0].replace(/\/$/, '')}/${pin.repository}/tar.gz/${pin.commit}`
  log?.info?.(`dotnet-agent-skills: downloading ${archiveUrl}`)

  let response
  try {
    response = await fetchImpl(archiveUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs ?? DEFAULT_TIMEOUT_MS),
    })
  } catch (error) {
    throw new Error(`cannot download the pinned skills: ${describe(error)}`)
  }
  if (!response.ok) throw new Error(`cannot download the pinned skills: HTTP ${response.status}`)

  const declared = Number(response.headers.get('content-length') ?? '0')
  if (declared > (maxArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES)) {
    throw new Error(`archive is larger than the ${maxArchiveBytes} byte limit`)
  }
  const archive = new Uint8Array(await response.arrayBuffer())
  if (archive.length > (maxArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES)) {
    throw new Error(`archive is larger than the ${maxArchiveBytes} byte limit`)
  }

  let files
  try {
    files = stripArchiveRoot(readArchive(archive))
  } catch (error) {
    throw new Error(`cannot read the pinned archive: ${describe(error)}`)
  }
  if (!files.has(pin.license)) throw new Error(`archive has no ${pin.license}`)
  for (const path of files.keys()) {
    if (!isKeptPath(path)) continue
  }

  const kept = selectFiles(files)
  const measured = digestFiles(kept)
  if (pin.bytes !== undefined && measured.bytes !== pin.bytes) {
    throw new Error(`archive size ${measured.bytes} does not match the pin ${pin.bytes}`)
  }
  if (pin.sha256 !== undefined && measured.sha256 !== pin.sha256) {
    throw new Error(`archive digest ${measured.sha256} does not match the pin ${pin.sha256}`)
  }

  await publish(directory, kept, pin, fs)
}

async function publish(directory, kept, pin, fs) {
  const staging = `${directory}.tmp-${process.pid}-${Math.random().toString(16).slice(2, 8)}`
  await fs.mkdir(staging)
  try {
    for (const file of kept) {
      const target = `${staging}/${file.path}`
      await fs.mkdir(target.slice(0, target.lastIndexOf('/')))
      await fs.writeFile(target, file.data)
    }
    await fs.writeFile(`${staging}/.pin.json`, `${JSON.stringify(pin, null, 2)}\n`)
    try {
      await fs.rename(staging, directory)
    } catch (error) {
      // Another process of this profile published first; keep its copy.
      if (await fs.exists(directory)) {
        await fs.remove(staging)
        return
      }
      throw error
    }
  } catch (error) {
    await fs.remove(staging).catch(() => {})
    throw error
  }
}

function describe(error) {
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? `: ${error.cause.message}` : ''
    return `${error.name}: ${error.message}${cause}`
  }
  return String(error)
}
