import assert from 'node:assert/strict'
import test from 'node:test'
import { MANIFEST_SCHEMA_VERSION, parseManifest, samePin, toManifest } from '../lib/manifest.js'

const PIN = {
  repository: 'dotnet/skills',
  commit: 'bac663610e88e2dfa560f0b050d5c20f510cc9d9',
  sha256: 'd19753e617b09e4c0d63d958b7b382a7c3f2874714c0e2f80e6937bfb31e4c68',
  bytes: 3021864,
  files: 364,
  directory: 'plugins',
  exclude: ['.claude-plugin', '.codex-plugin'],
  license: 'LICENSE',
}

test('a manifest round-trips through the pin shape', () => {
  const manifest = toManifest(PIN, '2026-12-14T00:00:00.000Z')
  assert.equal(manifest.schemaVersion, MANIFEST_SCHEMA_VERSION)
  assert.equal(manifest.releasedAt, '2026-12-14T00:00:00.000Z')
  const parsed = parseManifest(manifest)
  assert.equal(parsed.commit, PIN.commit)
  assert.equal(parsed.sha256, PIN.sha256)
  assert.equal(parsed.bytes, PIN.bytes)
  assert.equal(parsed.files, PIN.files)
  assert.equal(parsed.license, 'LICENSE')
  assert.deepEqual(parsed.exclude, PIN.exclude)
})

test('the repository may fall back to the bundled one', () => {
  const { repository, ...rest } = toManifest(PIN)
  const parsed = parseManifest(rest, { repository: 'dotnet/skills' })
  assert.equal(parsed.repository, 'dotnet/skills')
})

test('a manifest with a wrong commit, digest, size, or schema fails closed', () => {
  const base = toManifest(PIN)
  assert.throws(() => parseManifest({ ...base, commit: 'main' }), /invalid commit/)
  assert.throws(() => parseManifest({ ...base, sha256: 'abc' }), /invalid sha256/)
  assert.throws(() => parseManifest({ ...base, bytes: 0 }), /invalid bytes/)
  assert.throws(() => parseManifest({ ...base, files: 1.5 }), /invalid files/)
  assert.throws(() => parseManifest({ ...base, schemaVersion: 2 }), /unsupported schemaVersion/)
  assert.throws(() => parseManifest(null), /not an object/)
  assert.throws(() => parseManifest({ ...base, repository: 'dotnet' }), /invalid repository/)
})

test('samePin compares the commit and the digest', () => {
  assert.equal(samePin(PIN, { ...PIN }), true)
  assert.equal(samePin(PIN, { ...PIN, commit: 'a'.repeat(40) }), false)
  assert.equal(samePin(PIN, { ...PIN, sha256: 'b'.repeat(64) }), false)
})
