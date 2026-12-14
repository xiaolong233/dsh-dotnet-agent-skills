import assert from 'node:assert/strict'
import test from 'node:test'
import { registerStatusCommand, trackGroup } from '../lib/command.js'

function fakeContext() {
  const registrations = []
  return {
    registrations,
    get(name) {
      if (name !== 'commands') return undefined
      return {
        register(definition) {
          registrations.push(definition)
          return () => {
            definition.disposed = true
          }
        },
      }
    },
  }
}

function fakeSource(overrides = {}) {
  const snapshot = {
    origin: 'bundled',
    repository: 'dotnet/skills',
    commit: 'bac663610e88e2dfa560f0b050d5c20f510cc9d9',
    sha256: 'd19753e617b09e4c0d63d958b7b382a7c3f2874714c0e2f80e6937bfb31e4c68',
    bytes: 3021864,
    files: 364,
    directory: 'C:\\cache\\skills-d19753e617b09e4c',
    state: 'ready',
    installError: null,
    error: null,
    checking: false,
    manifestUrl: '',
    ...overrides,
  }
  return {
    snapshot,
    retried: 0,
    updateResult: { result: 'current' },
    retry() {
      this.retried += 1
    },
    async check() {
      return this.updateResult
    },
    release() {},
  }
}

test('the command reports the source, the pin, the cache, and the groups', async () => {
  const ctx = fakeContext()
  const source = fakeSource()
  const untrack = trackGroup('dotnet', source)
  const dispose = registerStatusCommand(ctx)
  try {
    const [definition] = ctx.registrations
    assert.equal(definition.name, 'dotnet-skills')

    const result = await definition.handler({ rawInput: '' })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /source: bundled pin/)
    assert.match(result.text, /dotnet\/skills@bac663610e88/)
    assert.match(result.text, /364 files, 2\.9 MB/)
    assert.match(result.text, /status: ready/)
    assert.match(result.text, /groups \(1, 5 skills\): dotnet/)
    assert.match(result.text, /available but off: dotnet-advanced/)
  } finally {
    dispose()
    untrack()
  }
})

test('a failed download reports its error', async () => {
  const ctx = fakeContext()
  const source = fakeSource({ state: 'failed', installError: 'HTTP 500' })
  const untrack = trackGroup('dotnet', source)
  const dispose = registerStatusCommand(ctx)
  try {
    const [definition] = ctx.registrations
    const result = await definition.handler({ rawInput: '' })
    assert.match(result.text, /status: failed \(HTTP 500\)/)
  } finally {
    dispose()
    untrack()
  }
})

test('refresh retries, update reports the manifest result, and unknown input is rejected', async () => {
  const ctx = fakeContext()
  const source = fakeSource()
  const untrack = trackGroup('dotnet', source)
  const dispose = registerStatusCommand(ctx)
  try {
    const [definition] = ctx.registrations

    const refreshed = await definition.handler({ rawInput: 'refresh' })
    assert.equal(refreshed.kind, 'success')
    assert.equal(source.retried, 1)

    source.updateResult = { result: 'updated', commit: '9f3c000000000000000000000000000000000000' }
    const updated = await definition.handler({ rawInput: 'update' })
    assert.match(updated.text, /Updated to 9f3c00000000/)

    source.updateResult = { result: 'failed', error: 'manifest HTTP 503' }
    const failed = await definition.handler({ rawInput: 'update' })
    assert.equal(failed.kind, 'error')
    assert.match(failed.text, /manifest HTTP 503/)

    const bogus = await definition.handler({ rawInput: 'bogus' })
    assert.equal(bogus.kind, 'error')
  } finally {
    dispose()
    untrack()
  }
})

test('the disposer removes the command', () => {
  const ctx = fakeContext()
  const dispose = registerStatusCommand(ctx)
  const [definition] = ctx.registrations
  dispose()
  assert.equal(definition.disposed, true)
})
