#!/usr/bin/env node
// Regenerate `skills-manifest.json` from dotnet/skills.
//
//   node scripts/manifest-ci.mjs              # resolve main, download, verify
//   node scripts/manifest-ci.mjs --from-pin   # bootstrap from the bundled pin, no network
//
// Prints what changed. Writes the file only when the upstream commit or its
// digest differs, so the scheduled workflow commits nothing on an unchanged
// repository.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { buildPin } from '../lib/pin-builder.js'
import { parseManifest, samePin, toManifest } from '../lib/manifest.js'
import { PIN } from '../lib/pin.js'

function arg(name, fallback) {
  const index = process.argv.indexOf(name)
  return index === -1 ? fallback : process.argv[index + 1] ?? fallback
}

const out = arg('--out', 'skills-manifest.json')
const fromPin = process.argv.includes('--from-pin')
const pin = fromPin
  ? PIN
  : await buildPin({
      repository: arg('--repository', 'dotnet/skills'),
      commit: arg('--commit', 'main'),
      url: arg('--url', 'https://codeload.github.com'),
      license: arg('--license', 'LICENSE'),
    })
const manifest = toManifest(pin)

if (existsSync(out)) {
  try {
    const current = parseManifest(JSON.parse(readFileSync(out, 'utf8')))
    if (samePin(current, pin)) {
      process.stdout.write(`unchanged: ${pin.commit.slice(0, 12)}\n`)
      process.exit(0)
    }
    process.stdout.write(`upstream moved: ${current.commit.slice(0, 12)} -> ${pin.commit.slice(0, 12)}\n`)
  } catch (error) {
    process.stdout.write(`current manifest is invalid (${error.message}); replacing it\n`)
  }
}

writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
process.stdout.write(`wrote ${out}: ${pin.commit.slice(0, 12)}, ${pin.files} files, ${pin.bytes} bytes\n`)
