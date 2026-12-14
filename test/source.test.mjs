import assert from 'node:assert/strict'
import test from 'node:test'
import { join } from 'node:path'
import { PIN } from '../lib/pin.js'
import { toManifest } from '../lib/manifest.js'
import { acquireSource } from '../lib/source.js'

process.env.DSH_HOME = join(process.env.TEMP ?? process.env.TMPDIR ?? '.', 'dsh-source-test')

const NEXT = {
  ...PIN,
  commit: '9f3c0d7b1d2a3e4f5061728394a5b6c7d8e9f001',
  sha256: 'a'.repeat(64),
  bytes: 3100000,
  files: 370,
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

function makeSource(key, { document, fail = false, interval = 60_000 } = {}) {
  return acquireSource({
    key,
    config: { source: { manifestUrl: 'https://example.test/skills-manifest.json', checkIntervalMs: interval } },
    fs: { exists: async () => true },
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

test('without a manifest URL the source reports no-manifest and retries installs', async () => {
  const source = acquireSource({
    key: 'update-5',
    config: {},
    fs: { exists: async () => true },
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
