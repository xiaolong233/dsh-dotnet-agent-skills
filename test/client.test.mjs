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
  // A test may force the status hook's value to render the panel's data branch
  // without a browser, a real React runtime, or the network. Only the state
  // whose initial value is the status snapshot (a `phase` object) is replaced,
  // so unrelated hooks such as the retry flag keep their own values.
  useState: (initial) => {
    const forced = globalThis.__clientTestState
    if (forced !== undefined && initial !== null && typeof initial === 'object' && 'phase' in initial) {
      return [forced, () => {}]
    }
    return [initial, () => {}]
  },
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

function findComponent(node, name) {
  if (node === null || node === undefined || typeof node !== 'object') return null
  if (typeof node.type === 'function' && node.type.name === name) return node
  for (const child of node.children ?? []) {
    const found = findComponent(child, name)
    if (found) return found
  }
  return null
}

function collectText(node) {
  if (node === null || node === undefined || node === false) return []
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  if (Array.isArray(node)) return node.flatMap(collectText)
  return collectText(node.children)
}

function renderStatusSection(state) {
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
  const panel = Section({ subject: { kind: 'bundle', pkg: { name: 'dsh-dotnet-agent-skills' } } })
  const panelTree = panel.type(panel.props)
  const status = findComponent(panelTree, 'StatusBody')
  assert.ok(status, 'the panel renders a StatusBody')
  globalThis.__clientTestState = state
  try {
    return collectText(status.type(status.props)).join(' | ')
  } finally {
    delete globalThis.__clientTestState
  }
}

const READY = {
  phase: 'ready',
  error: null,
  data: {
    ok: true,
    pin: {
      repository: 'dotnet/skills',
      commit: 'bac663610e88e2dfa560f0b050d5c20f510cc9d9',
      bytes: 3021864,
      files: 364,
      sha256: 'd19753e617b09e4c0d63d958b7b382a7c3f2874714c0e2f80e6937bfb31e4c68',
    },
    install: { state: 'ready', error: null, directory: 'C:\\cache\\skills-d19753e617b09e4c' },
    groups: [
      { id: 'dotnet', count: 5, enabled: true },
      { id: 'dotnet-diag', count: 7, enabled: false },
    ],
  },
}

test('the ready panel shows the pin, the cache, the enabled groups, and the retry control', () => {
  const text = renderStatusSection(READY)
  assert.match(text, /bac663610e88/)
  assert.match(text, /364 files/)
  assert.match(text, /2\.9 MB/)
  assert.match(text, /C:\\cache\\skills-d19753e617b09e4c/)
  assert.match(text, /dotnet · 5/)
  assert.match(text, /5 on/)
  assert.match(text, /Retry download/)
  assert.doesNotMatch(text, /dotnet-diag/)
})

test('a failed download renders its error without hiding the groups', () => {
  const failed = {
    ...READY,
    data: {
      ...READY.data,
      install: { state: 'failed', error: 'HTTP 503', directory: 'C:\\cache\\skills-x' },
    },
  }
  const text = renderStatusSection(failed)
  assert.match(text, /failed/)
  assert.match(text, /HTTP 503/)
  assert.match(text, /dotnet · 5/)
})

test('the loading state renders before any snapshot arrives', () => {
  const text = renderStatusSection({ phase: 'loading', data: null, error: null })
  assert.match(text, /Reading status/)
})
