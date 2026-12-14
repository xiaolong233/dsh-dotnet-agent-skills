#!/usr/bin/env node
// Maintainer tool: pin one commit of dotnet/skills and write `pin.json`.
//
//   node scripts/pin.mjs --commit main
//   node scripts/pin.mjs --commit <full sha> --repository dotnet/skills --out pin.json
//
// The runtime downloader verifies a download against whatever this writes.
// Requires network access to the archive prefix and, for a branch or tag, to
// api.github.com.

import { writeFileSync } from 'node:fs'
import { buildPin, DEFAULT_LICENSE, DEFAULT_URL } from '../lib/pin-builder.js'

function parseArgs(argv) {
  const options = {
    repository: 'dotnet/skills',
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

async function main() {
  const options = parseArgs(process.argv.slice(2))
  process.stdout.write(`pinning ${options.repository}@${options.commit}\n`)
  const pin = await buildPin(options)
  writeFileSync(options.out, `${JSON.stringify(pin, null, 2)}\n`, 'utf8')
  process.stdout.write(`${JSON.stringify(pin, null, 2)}\n`)
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
