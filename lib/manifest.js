// The rolling-update channel: a manifest published beside the plugin pins one
// upstream commit with the same byte count and digest the bundled `pin.json`
// carries. A scheduled workflow regenerates it, so skills can move forward
// without republishing the npm package.

export const MANIFEST_SCHEMA_VERSION = 1

const REPOSITORY = /^[\w.-]+\/[\w.-]+$/
const COMMIT = /^[0-9a-f]{40}$/
const SHA256 = /^[0-9a-f]{64}$/

/**
 * Validate a manifest document and turn it into the same pin shape the
 * installer expects. Throws on any malformed field: a rolling channel must
 * fail closed rather than fall back to an unverified download.
 */
export function parseManifest(value, { repository } = {}) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('manifest: not an object')
  }
  if (value.schemaVersion !== undefined && value.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    throw new Error(`manifest: unsupported schemaVersion ${String(value.schemaVersion)}`)
  }
  const repo = value.repository ?? repository
  if (typeof repo !== 'string' || !REPOSITORY.test(repo)) throw new Error('manifest: invalid repository')
  if (typeof value.commit !== 'string' || !COMMIT.test(value.commit)) throw new Error('manifest: invalid commit')
  if (typeof value.sha256 !== 'string' || !SHA256.test(value.sha256)) throw new Error('manifest: invalid sha256')
  for (const key of ['bytes', 'files']) {
    if (!Number.isInteger(value[key]) || value[key] <= 0) throw new Error(`manifest: invalid ${key}`)
  }
  return {
    repository: repo,
    commit: value.commit,
    sha256: value.sha256,
    bytes: value.bytes,
    files: value.files,
    directory: typeof value.directory === 'string' ? value.directory : 'plugins',
    exclude: Array.isArray(value.exclude) ? value.exclude.filter((item) => typeof item === 'string') : [],
    license: typeof value.license === 'string' ? value.license : 'LICENSE',
    releasedAt: typeof value.releasedAt === 'string' ? value.releasedAt : null,
  }
}

/** Build the manifest document from a pin plus a release timestamp. */
export function toManifest(pin, releasedAt = new Date().toISOString()) {
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    repository: pin.repository,
    commit: pin.commit,
    directory: pin.directory ?? 'plugins',
    exclude: pin.exclude ?? [],
    license: pin.license ?? 'LICENSE',
    bytes: pin.bytes,
    files: pin.files,
    sha256: pin.sha256,
    releasedAt,
  }
}

/** True when both pins name the same upstream content. */
export function samePin(left, right) {
  return left.commit === right.commit && left.sha256 === right.sha256
}
