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

function fakeInstall(overrides = {}) {
  return {
    state: 'ready',
    error: null,
    directory: 'C:\\cache\\skills-d19753e617b09e4c',
    retry() {
      this.retried = (this.retried ?? 0) + 1
    },
    ...overrides,
  }
}

test('the command reports the pin, the cache, and the enabled groups', () => {
  const ctx = fakeContext()
  const install = fakeInstall()
  const untrack = trackGroup('dotnet', install)
  const dispose = registerStatusCommand(ctx)
  try {
    assert.equal(ctx.registrations.length, 1)
    const [definition] = ctx.registrations
    assert.equal(definition.name, 'dotnet-skills')
    assert.match(definition.description, /\.NET/)

    const result = definition.handler({ rawInput: '' })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /dotnet\/skills@[0-9a-f]{12}/)
    assert.match(result.text, /status: ready/)
    assert.match(result.text, /skills-d19753e617b09e4c/)
    assert.match(result.text, /groups \(1, 5 skills\): dotnet/)
    assert.match(result.text, /available but off: dotnet-advanced/)
  } finally {
    dispose()
    untrack()
  }
})

test('refresh asks every loaded install to retry', () => {
  const ctx = fakeContext()
  const install = fakeInstall({ state: 'failed', error: new Error('HTTP 500') })
  const untrack = trackGroup('dotnet', install)
  const dispose = registerStatusCommand(ctx)
  try {
    const [definition] = ctx.registrations
    const failed = definition.handler({ rawInput: '' })
    assert.match(failed.text, /status: failed \(HTTP 500\)/)

    const refreshed = definition.handler({ rawInput: 'refresh' })
    assert.equal(refreshed.kind, 'success')
    assert.equal(install.retried, 1)
  } finally {
    dispose()
    untrack()
  }
})

test('an unknown argument is rejected and the disposer removes the command', () => {
  const ctx = fakeContext()
  const dispose = registerStatusCommand(ctx)
  const [definition] = ctx.registrations
  assert.equal(definition.handler({ rawInput: 'bogus' }).kind, 'error')
  dispose()
  assert.equal(definition.disposed, true)
})
