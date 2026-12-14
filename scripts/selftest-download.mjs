#!/usr/bin/env node
// End-to-end check of the download pipeline against a workspace directory.
// The DSH host is not sandboxed, but a shell session is: this keeps the test
// inside the workspace.

import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { acquireInstall } from '../lib/install.js'
import { PIN } from '../lib/pin.js'
import { join } from 'node:path'

const directory = join(process.cwd(), '.cache-selftest')
const fs = {
  async exists(path) {
    try {
      await access(path)
      return true
    } catch {
      return false
    }
  },
  mkdir: (path) => mkdir(path, { recursive: true }),
  writeFile: (path, data) => writeFile(path, data),
  rename: (from, to) => rename(from, to),
  remove: (path) => rm(path, { recursive: true, force: true }),
}

await rm(directory, { recursive: true, force: true })
const install = acquireInstall(PIN, {
  directory,
  fs,
  fetchImpl: (input, init) => fetch(input, init),
  urls: [],
  log: { info: (message) => process.stdout.write(`${message}\n`) },
})
install.start()
await new Promise((resolve) => {
  const unsubscribe = install.subscribe((state, error) => {
    unsubscribe()
    process.stdout.write(`state=${state} error=${error instanceof Error ? error.message : error}\n`)
    resolve()
  })
})
install.release()
process.exitCode = install.state === 'ready' ? 0 : 1
