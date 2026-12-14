import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { PIN } from '../lib/pin.js'
import { createProvider } from '../lib/provider.js'

// Exercises the provider against the cache this machine actually downloaded.
// Skips on a clean checkout where the plugin has never run.
const home = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
const candidates = [
  join(home, 'cache', 'dsh-dotnet-agent-skills', 'desktop', `skills-${PIN.sha256.slice(0, 16)}`),
  join(home, 'cache', 'dsh-dotnet-agent-skills', `skills-${PIN.sha256.slice(0, 16)}`),
]
const directory = candidates.find((path) => existsSync(path))
const CORE = ['csharp-expert', 'csharp-refactoring', 'dotnet-breaking-changes', 'msbuild', 'setup-local-sdk']

test('the core group matches the pinned upstream skills', { skip: directory === undefined }, async () => {
  const provider = createProvider({ id: 'dotnet', title: 'C# and .NET core', directory })
  const listed = await provider.list()
  assert.equal(listed.complete, true)
  assert.deepEqual(
    listed.candidates.map((candidate) => candidate.name),
    CORE,
  )
  for (const candidate of listed.candidates) {
    assert.ok(candidate.description.length > 0)
    assert.ok(candidate.description.length <= 500)
    assert.equal(candidate.provider, 'dotnet-agent-skills-dotnet')
    assert.ok(candidate.resourceBase.path.startsWith(directory))
  }
})

test('a real skill loads its body and keeps its base directory', { skip: directory === undefined }, async () => {
  const provider = createProvider({ id: 'dotnet', title: 'C# and .NET core', directory })
  const listed = await provider.list()
  const target = listed.candidates.find((candidate) => candidate.name === 'setup-local-sdk')
  const loaded = await provider.get(target)
  assert.match(loaded.content, /^# setup-local-sdk/)
  assert.doesNotMatch(loaded.content, /^---/)
  assert.match(loaded.resourceBase.path, /plugins[\\/]dotnet[\\/]skills[\\/]setup-local-sdk$/)
})

test('index mode lists one group skill that points at the real member files', { skip: directory === undefined }, async () => {
  const provider = createProvider({ id: 'dotnet', title: 'C# and .NET core', directory, config: { mode: 'index' } })
  const listed = await provider.list()
  assert.equal(listed.candidates.length, 1)
  const loaded = await provider.get(listed.candidates[0])
  for (const name of CORE) {
    assert.match(loaded.content, new RegExp(`plugins/dotnet/skills/${name}/SKILL\\.md`))
  }
  assert.match(loaded.content, /5 \.NET skills/)
})
