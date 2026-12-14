// Minimal, dependency-free reader for the tar.gz archives that
// https://codeload.github.com serves for a commit.
//
// Only what this plugin needs: regular files, pax/GNU long names, and a hard
// upper bound on the decompressed size. Anything else (links, devices,
// duplicates) is rejected so a hostile archive cannot smuggle a path the
// selector would not see.

import { gunzipSync } from 'node:zlib'

const BLOCK = 512

/** Decompressed bytes one archive may expand to; codeload archives of the
 * pinned repository are ~15 MiB and this leaves ample headroom. */
export const MAX_UNCOMPRESSED_BYTES = 64 * 1024 * 1024

function readString(buffer, offset, length) {
  const field = buffer.subarray(offset, offset + length)
  const end = field.indexOf(0)
  return field.subarray(0, end === -1 ? field.length : end).toString('utf8')
}

function readOctal(buffer, offset, length) {
  const text = readString(buffer, offset, length).trim()
  if (text === '') return 0
  const value = Number.parseInt(text, 8)
  if (!Number.isFinite(value) || value < 0) throw new Error('tar: invalid octal field')
  return value
}

function parsePax(payload) {
  const result = {}
  let index = 0
  while (index < payload.length) {
    const space = payload.indexOf(0x20, index)
    if (space === -1) break
    const length = Number.parseInt(payload.subarray(index, space).toString('utf8'), 10)
    if (!Number.isFinite(length) || length <= 0) break
    const record = payload.subarray(space + 1, index + length - 1).toString('utf8')
    const equals = record.indexOf('=')
    if (equals > 0) result[record.slice(0, equals)] = record.slice(equals + 1)
    index += length
  }
  return result
}

function assertSafePath(path) {
  if (path === '' || path.startsWith('/') || path.includes('\\')) {
    throw new Error(`tar: unsafe path "${path}"`)
  }
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') {
      throw new Error(`tar: unsafe path "${path}"`)
    }
  }
}

/**
 * Expand a gzip-compressed tar archive into its regular files.
 *
 * @param {Uint8Array} gzipBytes
 * @returns {Map<string, Buffer>} repository path -> contents
 */
export function readArchive(gzipBytes) {
  const tar = gunzip(gzipBytes)
  const files = new Map()
  let offset = 0
  let pending = {}

  while (offset + BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + BLOCK)
    if (header.every((byte) => byte === 0)) break

    const type = String.fromCharCode(header[156] || 0x30)
    const size = readOctal(header, 124, 12)
    const bodyStart = offset + BLOCK
    const bodyEnd = bodyStart + size
    if (bodyEnd > tar.length) throw new Error('tar: truncated entry')
    const body = tar.subarray(bodyStart, bodyEnd)

    if (type === 'x') {
      pending = { ...pending, ...parsePax(body) }
      offset = bodyStart + Math.ceil(size / BLOCK) * BLOCK
      continue
    }
    if (type === 'g' || type === 'L' || type === 'K') {
      // Global pax headers and GNU long name/link blocks carry no payload we use.
      if (type === 'L') pending.path = body.toString('utf8').replace(/\0+$/, '')
      offset = bodyStart + Math.ceil(size / BLOCK) * BLOCK
      continue
    }

    let path = pending.path ?? readString(header, 0, 100)
    const prefix = readString(header, 345, 155)
    if (prefix !== '' && pending.path === undefined) path = `${prefix}/${path}`
    pending = {}

    if (type === '5') {
      offset = bodyStart + Math.ceil(size / BLOCK) * BLOCK
      continue
    }
    if (type !== '0' && type !== '\0') {
      throw new Error(`tar: unsupported entry type "${type}" for "${path}"`)
    }
    assertSafePath(path)
    if (files.has(path)) throw new Error(`tar: duplicate entry "${path}"`)
    files.set(path, Buffer.from(body))
    offset = bodyStart + Math.ceil(size / BLOCK) * BLOCK
  }

  return files
}

/**
 * Remove the single `<owner>-<repository>-<sha>/` directory GitHub prefixes
 * every archive with, and reject archives that do not have exactly one.
 */
export function stripArchiveRoot(files) {
  const roots = new Set()
  for (const path of files.keys()) roots.add(path.split('/')[0])
  if (roots.size !== 1) throw new Error('tar: archive does not have exactly one top-level directory')
  const [root] = roots
  const stripped = new Map()
  for (const [path, contents] of files) {
    const relative = path.slice(root.length + 1)
    if (relative === '') continue
    stripped.set(relative, contents)
  }
  return stripped
}

function gunzip(bytes) {
  return gunzipSync(bytes, { maxOutputLength: MAX_UNCOMPRESSED_BYTES })
}
