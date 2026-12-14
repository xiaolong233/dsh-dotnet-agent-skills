import assert from 'node:assert/strict'
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { PIN } from '../lib/pin.js'
import { toManifest } from '../lib/manifest.js'
import { acquireSource } from '../lib/source.js'

const HOME = join(process.cwd(), '.test-dsh')
process.env.DSH_HOME = HOME

after(async () => {
  await rm(HOME, { recursive: true, force: true })
})

const NEXT = {
  ...PIN,
  commit: '9f3c0d7b1d2a3e4f5061728394a5b6c7d8e9f001',
  sha256: 'a'.repeat(64),
  bytes: 3100000,
  files: 370,
}

const fakeFs = {
  async exists(path) {
    try {
      await access(path)
      return true
    } catch {
      return false
    }
  },
  readFile: (path) => readFile(path, 'utf8'),
}

function fakeInstall(_pin, options) {
  const entry = {
    directory: options.directory,
    state: 'idle',
    error: null,
    listener: null,
    start() {
      entry.state = 'downloading'
      queueMicrotask(() => {
        entry.state = 'ready'
        const listener = entry.listener
        entry.listener = null
        listener?.('ready', null)
      })
    },
    subscribe(callback) {
      if (entry.state === 'ready' || entry.state === 'failed') {
        queueMicrotask(() => callback(entry.state, entry.error))
        return () => {}
      }
      entry.listener = callback
      return () => {
        if (entry.listener === callback) entry.listener = null
      }
    },
    retry() {
      entry.retries = (entry.retries ?? 0) + 1
    },
    release() {
      entry.released = true
    },
  }
  return entry
}

function fakeFetch(document, { fail = false } = {}) {
  return async () => {
    if (fail) throw new Error('network down')
    return { ok: true, status: 200, json: async () => document }
  }
}

function makeSource(key, { document, fail = false, interval = 60_000, config } = {}) {
  return acquireSource({
    key,
    config: config ?? { source: { manifestUrl: 'https://example.test/skills-manifest.json', checkIntervalMs: interval } },
    fs: fakeFs,
    fetchImpl: fakeFetch(document, { fail }),
    acquireInstallImpl: fakeInstall,
  })
}

test('a newer manifest swaps the active directory once and notifies rows', async () => {
  const source = makeSource('update-1', { document: toManifest(NEXT) })
  let notified = 0
  source.subscribe(() => {
    notified += 1
  })
  try {
    const result = await source.check({ force: true })
    assert.equal(result.result, 'updated')
    assert.equal(result.commit, NEXT.commit)
    assert.ok(source.directory.endsWith(NEXT.sha256.slice(0, 16)))
    assert.equal(source.snapshot.origin, 'manifest')
    assert.equal(source.snapshot.commit, NEXT.commit)
    assert.equal(notified, 1)

    const again = await source.check({ force: true })
    assert.equal(again.result, 'current')
  } finally {
    source.release()
  }
})

test('an unchanged manifest keeps the bundled directory', async () => {
  const source = makeSource('update-2', { document: toManifest(PIN) })
  try {
    const result = await source.check({ force: true })
    assert.equal(result.result, 'current')
    assert.equal(source.snapshot.origin, 'bundled')
    assert.ok(source.directory.endsWith(PIN.sha256.slice(0, 16)))
  } finally {
    source.release()
  }
})

test('a failed or malformed check keeps the current commit and reports it', async () => {
  const broken = makeSource('update-3', { document: toManifest(NEXT), fail: true })
  try {
    const result = await broken.check({ force: true })
    assert.equal(result.result, 'failed')
    assert.match(broken.snapshot.error, /network down/)
    assert.equal(broken.snapshot.origin, 'bundled')
    assert.ok(broken.directory.endsWith(PIN.sha256.slice(0, 16)))

    const skipped = await broken.check()
    assert.equal(skipped.result, 'skipped')
  } finally {
    broken.release()
  }

  const malformed = makeSource('update-4', { document: { ...toManifest(NEXT), commit: 'main' } })
  try {
    const result = await malformed.check({ force: true })
    assert.equal(result.result, 'failed')
    assert.match(malformed.snapshot.error, /invalid commit/)
  } finally {
    malformed.release()
  }
})

test('without a channel the source reports no-manifest and retries installs', async () => {
  const source = acquireSource({
    key: 'update-5',
    config: {},
    fs: fakeFs,
    fetchImpl: fakeFetch({}),
    acquireInstallImpl: fakeInstall,
  })
  try {
    const result = await source.check({ force: true })
    assert.equal(result.result, 'no-manifest')
    source.retry()
    assert.equal(source.snapshot.origin, 'bundled')
  } finally {
    source.release()
  }
})

test('a local manifest file is a first-class channel', async () => {
  await mkdir(HOME, { recursive: true })
  const file = join(HOME, 'local-manifest.json')
  await writeFile(file, JSON.stringify(toManifest(NEXT)), 'utf8')
  const source = makeSource('update-6', { config: { source: { manifestPath: file } } })
  try {
    const result = await source.check({ force: true })
    assert.equal(result.result, 'updated')
    assert.ok(source.directory.endsWith(NEXT.sha256.slice(0, 16)))
    assert.match(source.snapshot.manifestUrl, /^file:/)
  } finally {
    source.release()
  }
})

test('a row may declare the channel after the source already exists', async () => {
  const fetchImpl = fakeFetch(toManifest(PIN))
  const first = acquireSource({ key: 'update-7', config: {}, fs: fakeFs, fetchImpl, acquireInstallImpl: fakeInstall })
  const second = acquireSource({
    key: 'update-7',
    config: { source: { manifestUrl: 'https://example.test/late.json' } },
    fs: fakeFs,
    fetchImpl,
    acquireInstallImpl: fakeInstall,
  })
  try {
    assert.equal(first, second)
    const result = await first.check({ force: true })
    assert.equal(result.result, 'current')
    assert.equal(first.snapshot.manifestUrl, 'https://example.test/late.json')
  } finally {
    first.release()
    second.release()
  }
})
