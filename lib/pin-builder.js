import { readArchive, stripArchiveRoot } from './tar.js'
import { selectFiles } from './selection.js'
import { digestFiles } from './digest.js'

const DEFAULT_URL = 'https://codeload.github.com'
const DEFAULT_LICENSE = 'LICENSE'

/** Resolve a branch, tag, or full commit id to the commit archive to pin. */
export async function resolveCommit(repository, ref) {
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

/**
 * Download one commit of the repository and compute the pin that both
 * `pin.json` and the rolling manifest carry.
 */
export async function buildPin({
  repository = 'dotnet/skills',
  commit = 'main',
  url = DEFAULT_URL,
  license = DEFAULT_LICENSE,
  fetchImpl = (input, init) => fetch(input, init),
} = {}) {
  const sha = await resolveCommit(repository, commit)
  const archiveUrl = `${url.replace(/\/$/, '')}/${repository}/tar.gz/${sha}`
  const response = await fetchImpl(archiveUrl, { redirect: 'follow' })
  if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`)
  const archive = new Uint8Array(await response.arrayBuffer())

  const files = stripArchiveRoot(readArchive(archive))
  if (!files.has(license)) throw new Error(`archive has no ${license}`)
  const kept = selectFiles(files)
  const { sha256, bytes, files: count } = digestFiles(kept)

  return {
    repository,
    commit: sha,
    directory: 'plugins',
    exclude: ['.claude-plugin', '.codex-plugin'],
    license,
    bytes,
    files: count,
    sha256,
  }
}

export { DEFAULT_URL, DEFAULT_LICENSE }
