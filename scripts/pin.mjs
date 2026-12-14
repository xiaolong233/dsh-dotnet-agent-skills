#!/usr/bin/env node
// Maintainer tool: pin one commit of dotnet/skills and print/write `pin.json`.
//
//   node scripts/pin.mjs --commit main
//   node scripts/pin.mjs --commit <full sha> --repository dotnet/skills --out pin.json
//
// The runtime downloader verifies a download against the pin this writes.
// Requires network access to the configured archive prefix and (only when
// `--commit main` or another branch name is used) to api.github.com.

import { writeFileSync } from 'node:fs'
import { readArchive, stripArchiveRoot } from '../lib/tar.js'
import { selectFiles } from '../lib/selection.js'
import { digestFiles } from '../lib/digest.js'

const DEFAULT_REPOSITORY = 'dotnet/skills'
const DEFAULT_URL = 'https://codeload.github.com'
const DEFAULT_LICENSE = 'LICENSE'

function parseArgs(argv) {
  const options = {
    repository: DEFAULT_REPOSITORY,
    commit: 'main',
    url: DEFAULT_URL,
    license: DEFAULT_LICENSE,
    out: 'pin.json',
  }
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index]
    const value = argv[index + 1]
    switch (name) {
      case '--repository':
        options.repository = value
        index += 1
        break
      case '--commit':
        options.commit = value
        index += 1
        break
      case '--url':
        options.url = value
        index += 1
        break
      case '--license':
        options.license = value
        index += 1
        break
      case '--out':
        options.out = value
        index += 1
        break
      case '--help':
        printUsage()
        process.exit(0)
        break
      default:
        throw new Error(`unknown argument "${name}"`)
    }
  }
  return options
}

function printUsage() {
  process.stdout.write(
    'usage: node scripts/pin.mjs [--repository owner/repo] [--commit <ref|sha>] ' +
      '[--url <archive prefix>] [--license <path>] [--out <path>]\n',
  )
}

async function resolveCommit(repository, ref) {
  if (/^[0-9a-f]{40}$/i.test(ref)) return ref.toLowerCase()
  const response = await fetch(`https://api.github.com/repos/${repository}/commits/${encodeURIComponent(ref)}`, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'dsh-dotnet-agent-skills' },
  })
  if (!response.ok) throw new Error(`cannot resolve ${ref}: HTTP ${response.status}`)
  const body = await response.json()
  if (typeof body.sha !== 'string' || !/^[0-9a-f]{40}$/.test(body.sha)) {
    throw new Error(`cannot resolve ${ref}: no commit sha in the response`)
  }
  return body.sha
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const commit = await resolveCommit(options.repository, options.commit)
  const archiveUrl = `${options.url.replace(/\/$/, '')}/${options.repository}/tar.gz/${commit}`

  process.stdout.write(`downloading ${archiveUrl}\n`)
  const response = await fetch(archiveUrl, { redirect: 'follow' })
  if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`)
  const archive = new Uint8Array(await response.arrayBuffer())
  process.stdout.write(`downloaded ${archive.length} bytes, expanding\n`)

  const files = stripArchiveRoot(readArchive(archive))
  if (!files.has(options.license)) throw new Error(`archive has no ${options.license}`)
  const kept = selectFiles(files)
  const { sha256, bytes, files: count } = digestFiles(kept)

  const pin = {
    repository: options.repository,
    commit,
    directory: 'plugins',
    exclude: ['.claude-plugin', '.codex-plugin'],
    license: options.license,
    bytes,
    files: count,
    sha256,
  }
  writeFileSync(options.out, `${JSON.stringify(pin, null, 2)}\n`, 'utf8')
  process.stdout.write(`${JSON.stringify(pin, null, 2)}\n`)
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
