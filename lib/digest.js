import { createHash } from 'node:crypto'

/**
 * Digest one pin's kept files.
 *
 * The scheme is deliberately simple and order-defined by the caller: for every
 * file in path order, hash the UTF-8 path, a NUL, the UTF-8 decimal byte
 * length, a NUL, and the bytes. GitHub keeps a commit archive's files stable
 * but not its compressed representation, so the digest never sees the archive.
 *
 * @param {Array<{ path: string, data: Uint8Array }>} files sorted by path
 */
export function digestFiles(files) {
  const hash = createHash('sha256')
  let bytes = 0
  for (const file of files) {
    hash.update(file.path, 'utf8')
    hash.update('\0')
    hash.update(String(file.data.length), 'utf8')
    hash.update('\0')
    hash.update(file.data)
    bytes += file.data.length
  }
  return { sha256: hash.digest('hex'), bytes, files: files.length }
}
