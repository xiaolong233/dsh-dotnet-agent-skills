#!/usr/bin/env node
// Load every runtime module once and fail on a syntax or import error.
// `node --check` cannot be trusted for ESM here, and importing is also the
// cheapest smoke test that the subpath entries exist.

import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const directories = ['lib', 'groups']
const failures = []
let loaded = 0

for (const directory of directories) {
  for (const name of readdirSync(join(root, directory))) {
    if (!name.endsWith('.js')) continue
    const file = join(root, directory, name)
    try {
      await import(pathToFileURL(file).href)
      loaded += 1
    } catch (error) {
      failures.push(`${directory}/${name}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

// The bundle patch must insert exactly the rows the package exports.
const { GROUPS } = await import(pathToFileURL(join(root, 'lib/groups.js')).href)
const { readFileSync } = await import('node:fs')
const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
for (const group of GROUPS) {
  if (!patch.includes(`dsh-dotnet-agent-skills/${group.id}`)) {
    failures.push(`cordis.patch.yml: missing row for ${group.id}`)
  }
}
if (!patch.includes('dsh-mcp-manager/server')) failures.push('cordis.patch.yml: missing the binlog MCP row')
if (!patch.includes('https://learn.microsoft.com/api/mcp')) {
  failures.push('cordis.patch.yml: missing the Microsoft Learn MCP row')
}
if (!/^\s*name:\s*'dsh-dotnet-agent-skills'\s*$/m.test(patch)) {
  failures.push('cordis.patch.yml: missing the bare package-root row the dsh.client declaration attaches to')
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(pkg.version ?? '')) {
  failures.push('package.json: version is not semver')
}
if (
  existsSync(join(root, 'CHANGELOG.md')) &&
  !readFileSync(join(root, 'CHANGELOG.md'), 'utf8').includes(`## [${pkg.version}]`)
) {
  failures.push(`CHANGELOG.md: no entry for the current version ${pkg.version}`)
}
if (!pkg.exports?.['./client']) failures.push('package.json: missing the ./client export')
if (!pkg.dsh?.client) failures.push('package.json: missing the dsh.client manifest')
if (pkg.exports?.['.'] !== './lib/ui-host.js') failures.push('package.json: the root export must be the host plugin')
if (pkg.exports?.['.'] !== pkg.main) failures.push('package.json: main and the root export must agree')

if (existsSync(join(root, 'skills-manifest.json'))) {
  try {
    const { parseManifest } = await import(pathToFileURL(join(root, 'lib/manifest.js')).href)
    parseManifest(JSON.parse(readFileSync(join(root, 'skills-manifest.json'), 'utf8')))
  } catch (error) {
    failures.push(`skills-manifest.json: ${error instanceof Error ? error.message : String(error)}`)
  }
}

// Every locale's detail document must exist, so a translation cannot point at
// a missing file.
for (const name of readdirSync(join(root, 'locale'))) {
  if (!name.endsWith('.json')) continue
  const locale = JSON.parse(readFileSync(join(root, 'locale', name), 'utf8'))
  const detail = locale.meta?.detail
  if (typeof detail === 'string' && !existsSync(join(root, detail))) {
    failures.push(`locale/${name}: detail document ${detail} does not exist`)
  }
}
for (const group of GROUPS) {
  if (!pkg.exports?.[`./${group.id}`]) failures.push(`package.json: missing export for ${group.id}`)
  if (!pkg.exports?.[`./${group.id}/icon`]) failures.push(`package.json: missing icon export for ${group.id}`)
}

if (failures.length > 0) {
  process.stderr.write(`${failures.join('\n')}\n`)
  process.exitCode = 1
} else {
  process.stdout.write(`checked ${loaded} modules, ${GROUPS.length} groups, patch and exports agree\n`)
}
