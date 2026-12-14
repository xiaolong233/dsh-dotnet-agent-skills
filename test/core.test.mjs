import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { parseFrontmatter } from '../lib/frontmatter.js'
import { digestFiles } from '../lib/digest.js'
import { isKeptPath, selectFiles } from '../lib/selection.js'
import { createProvider } from '../lib/provider.js'

const SKILL = `---
name: microbenchmarking
description: >
  Activate this skill when BenchmarkDotNet is involved.
  Do NOT use for profiling.
license: MIT
---

# Benchmark authoring

Body line.
`

test('parseFrontmatter reads folded, literal, and quoted scalars', () => {
  const folded = parseFrontmatter(SKILL)
  assert.equal(folded.data.name, 'microbenchmarking')
  assert.equal(folded.data.description, 'Activate this skill when BenchmarkDotNet is involved. Do NOT use for profiling.')
  assert.equal(folded.data.license, 'MIT')
  assert.match(folded.body, /^# Benchmark authoring\n\nBody line\.\n$/)

  const literal = parseFrontmatter('---\nname: x\ndescription: |\n  line one\n  line two\n---\nbody\n')
  assert.equal(literal.data.description, 'line one\nline two')

  const quoted = parseFrontmatter('---\nname: "a-b"\ndescription: "say \\"hi\\""\n---\nbody')
  assert.equal(quoted.data.name, 'a-b')
  assert.equal(quoted.data.description, 'say "hi"')
})

test('parseFrontmatter leaves a body without frontmatter untouched', () => {
  const parsed = parseFrontmatter('# Title\n\ntext\n')
  assert.deepEqual(parsed.data, {})
  assert.equal(parsed.body, '# Title\n\ntext\n')
})

test('the pin digest is order-defined and path-sensitive', () => {
  const first = digestFiles([
    { path: 'plugins/a/SKILL.md', data: Buffer.from('one') },
    { path: 'plugins/b/SKILL.md', data: Buffer.from('two') },
  ])
  const same = digestFiles([
    { path: 'plugins/a/SKILL.md', data: Buffer.from('one') },
    { path: 'plugins/b/SKILL.md', data: Buffer.from('two') },
  ])
  const renamed = digestFiles([
    { path: 'plugins/a/SKILL.md', data: Buffer.from('one' ) },
    { path: 'plugins/c/SKILL.md', data: Buffer.from('two') },
  ])
  assert.deepEqual(first, same)
  assert.equal(first.files, 2)
  assert.equal(first.bytes, 6)
  assert.notEqual(first.sha256, renamed.sha256)
})

test('selection keeps plugins and the license but no host manifests', () => {
  assert.equal(isKeptPath('LICENSE'), true)
  assert.equal(isKeptPath('plugins/dotnet/skills/a/SKILL.md'), true)
  assert.equal(isKeptPath('plugins/dotnet/.claude-plugin/plugin.json'), false)
  assert.equal(isKeptPath('.github/workflows/ci.yml'), false)

  const kept = selectFiles(
    new Map([
      ['LICENSE', Buffer.from('mit')],
      ['plugins/b/skills/x/SKILL.md', Buffer.from('x')],
      ['plugins/a/skills/y/SKILL.md', Buffer.from('y')],
      ['plugins/a/.codex-plugin/plugin.json', Buffer.from('{}')],
    ]),
  )
  assert.deepEqual(
    kept.map((file) => file.path),
    ['LICENSE', 'plugins/a/skills/y/SKILL.md', 'plugins/b/skills/x/SKILL.md'],
  )
})

function makeCache() {
  const root = mkdtempSync(join(tmpdir(), 'dsh-dotnet-skills-'))
  const skillDir = join(root, 'plugins', 'dotnet', 'skills', 'microbenchmarking')
  mkdirSync(skillDir, { recursive: true })
  writeFileSync(join(skillDir, 'SKILL.md'), SKILL)
  const second = join(root, 'plugins', 'dotnet', 'skills', 'skip-me')
  mkdirSync(second, { recursive: true })
  writeFileSync(join(second, 'SKILL.md'), '---\nname: skip-me\ndescription: excluded\n---\nbody\n')
  return root
}

test('provider lists parsed summaries and loads the body without frontmatter', async () => {
  const root = makeCache()
  const provider = createProvider({ id: 'dotnet', title: 'Core', directory: root, config: { excludeSkills: ['skip-me'] } })
  const listed = await provider.list()
  assert.equal(listed.complete, true)
  assert.equal(listed.candidates.length, 1)
  const [candidate] = listed.candidates
  assert.equal(candidate.name, 'microbenchmarking')
  assert.equal(candidate.invocation.modelInvocable, true)
  assert.match(candidate.description, /BenchmarkDotNet/)
  assert.ok(candidate.resourceBase.path.endsWith(join('skills', 'microbenchmarking')))

  const loaded = await provider.get(candidate)
  assert.match(loaded.content, /^# Benchmark authoring/)
  assert.ok(!loaded.content.includes('---'))
})

test('provider caps descriptions and reports an incomplete cache as empty', async () => {
  const root = makeCache()
  const provider = createProvider({ id: 'dotnet', title: 'Core', directory: root, config: { maxDescriptionChars: 10 } })
  const [candidate] = (await provider.list()).candidates
  assert.ok(candidate.description.length <= 10)

  const missing = createProvider({ id: 'dotnet', title: 'Core', directory: join(root, 'nope') })
  assert.deepEqual(await missing.list(), { candidates: [], complete: true })
})

test('index mode exposes one group skill whose body points at member files', async () => {
  const root = makeCache()
  const provider = createProvider({ id: 'dotnet', title: 'Core', directory: root, config: { mode: 'index' } })
  const listed = await provider.list()
  assert.equal(listed.candidates.length, 1)
  assert.equal(listed.candidates[0].name, 'dotnet')
  const loaded = await provider.get(listed.candidates[0])
  assert.match(loaded.content, /plugins\/dotnet\/skills\/microbenchmarking\/SKILL\.md/)
  assert.match(loaded.content, /plugins\/dotnet\/skills\/skip-me\/SKILL\.md/)
})
