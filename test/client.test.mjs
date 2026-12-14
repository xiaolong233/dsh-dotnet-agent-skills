import assert from 'node:assert/strict'
import test from 'node:test'

// The client module is the browser artifact; it talks to the module loader the
// Harness installs on `window`. Load it with a stub loader and a fake slots
// registry, then assert what it registers and for which page subject.
let loaded = null
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      loaded = definition
    },
  },
}

await import('../client.js')

const reactStub = {
  createElement: (...args) => ({ type: args[0], props: args[1], children: args.slice(2) }),
  useState: (initial) => [initial, () => {}],
  useEffect: () => {},
}

function loadPlugin() {
  return loaded.factory((name) => (name === 'react' ? reactStub : undefined))
}

test('the client module registers one section and nothing else', () => {
  assert.equal(loaded.id, 'dsh-dotnet-agent-skills')
  const plugin = loadPlugin()
  assert.deepEqual(plugin.inject, ['slots'])

  const registrations = []
  plugin.apply({
    get: () => undefined,
    slots: {
      inject: (_slot, callback) => callback(),
      register: (options, component) => {
        registrations.push({ options, component })
        return () => {}
      },
    },
  })

  assert.equal(registrations.length, 1)
  assert.equal(registrations[0].options.name, 'plugins.detail.section')
  assert.equal(registrations[0].options.id, 'dotnet-agent-skills')
  assert.equal(registrations[0].options.order, 20)
})

test('the section renders only for this bundle page', () => {
  const registrations = []
  loadPlugin().apply({
    get: () => undefined,
    slots: {
      inject: (_slot, callback) => callback(),
      register: (options, component) => {
        registrations.push({ options, component })
        return () => {}
      },
    },
  })
  const Section = registrations[0].component

  const ours = Section({ subject: { kind: 'bundle', pkg: { name: 'dsh-dotnet-agent-skills' } } })
  assert.ok(ours, 'renders on our bundle page')

  const other = Section({ subject: { kind: 'bundle', pkg: { name: '@michengai/dsh-archive-manager' } } })
  assert.equal(other, null, 'hidden on another bundle page')

  const row = Section({ subject: { kind: 'row', pkg: { name: 'dsh-dotnet-agent-skills' } } })
  assert.equal(row, null, 'hidden on a row page')

  const item = Section({ subject: { kind: 'item', id: 'x' } })
  assert.equal(item, null, 'hidden on an official item page')
})
