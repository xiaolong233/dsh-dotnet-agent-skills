// The kept-file selection and the digest that pins it.
//
// `scripts/pin.mjs` (maintainer, with network) and `lib/install.js` (runtime,
// after a download) run exactly this code, so a published pin and a verified
// download can never disagree about what "the files" are.

/** Never kept: host-specific plugin manifests that this plugin does not read. */
export const EXCLUDED_SEGMENTS = new Set(['.claude-plugin', '.codex-plugin'])

/** The repository-relative paths one pin keeps. */
export function isKeptPath(path) {
  if (path === 'LICENSE') return true
  if (!path.startsWith('plugins/')) return false
  const segments = path.split('/')
  if (segments.some((segment) => EXCLUDED_SEGMENTS.has(segment))) return false
  return true
}

/** Filter an archive to its kept files, sorted by path for a stable digest. */
export function selectFiles(files) {
  return [...files.entries()]
    .filter(([path]) => isKeptPath(path))
    .map(([path, data]) => ({ path, data }))
    .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0))
}
