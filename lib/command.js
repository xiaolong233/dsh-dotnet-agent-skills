import { GROUPS } from './groups.js'

/**
 * `/dotnet-skills` is one host command shared by every group row. Rows register
 * and unregister through this refcount, so the command exists while at least
 * one row is loaded and reports the shared source it sees.
 */
const shared = {
  refs: 0,
  groups: new Set(),
  sources: new Map(),
  commands: null,
  disposer: null,
}

export function trackGroup(groupId, source) {
  shared.groups.add(groupId)
  if (source) shared.sources.set(groupId, source)
  return () => {
    shared.groups.delete(groupId)
    shared.sources.delete(groupId)
  }
}

export function registerStatusCommand(ctx) {
  const commands = typeof ctx.get === 'function' ? ctx.get('commands') : undefined
  if (!commands || typeof commands.register !== 'function') return () => {}

  shared.refs += 1
  if (shared.disposer === null) {
    shared.commands = commands
    shared.disposer = commands.register({
      name: 'dotnet-skills',
      description: 'Show or update the .NET agent skills',
      input: { hint: '[update|refresh]' },
      handler: async ({ rawInput }) => {
        const action = typeof rawInput === 'string' ? rawInput.trim().toLowerCase() : ''
        if (action === 'update') return updateAction()
        if (action === 'refresh') return refreshAction()
        if (action !== '') return { kind: 'error', text: 'Usage: /dotnet-skills [update|refresh]' }
        return { kind: 'success', text: statusText() }
      },
    })
  }

  let released = false
  return () => {
    if (released) return
    released = true
    shared.refs -= 1
    if (shared.refs <= 0 && shared.disposer !== null) {
      const dispose = shared.disposer
      shared.disposer = null
      shared.commands = null
      dispose()
    }
  }
}

async function updateAction() {
  const source = firstSource()
  if (!source) return { kind: 'success', text: 'No .NET skills source is loaded.' }
  const result = await source.check({ force: true })
  switch (result.result) {
    case 'updated':
      return {
        kind: 'success',
        text: `Updated to ${result.commit.slice(0, 12)}; the skill catalog refreshes now.`,
      }
    case 'current':
      return { kind: 'success', text: 'Already at the newest pinned commit.' }
    case 'no-manifest':
      return {
        kind: 'success',
        text: 'No manifest URL is configured. Set config.source.manifestUrl to follow upstream without a release.',
      }
    case 'external':
      return { kind: 'success', text: 'This row reads an external skills directory; update it yourself.' }
    case 'busy':
      return { kind: 'success', text: 'An update check is already running.' }
    default:
      return {
        kind: 'error',
        text: `Update check failed: ${result.error ?? 'unknown error'}; keeping the current commit.`,
      }
  }
}

function refreshAction() {
  const sources = [...shared.sources.values()]
  for (const source of sources) source.retry()
  return {
    kind: 'success',
    text:
      sources.length === 0
        ? 'The .NET skills read an external directory; nothing to download.'
        : 'Retrying the pinned download in the background. Run /dotnet-skills again to check.',
  }
}

function statusText() {
  const snapshot = firstSnapshot()
  const lines = ['.NET agent skills']

  if (!snapshot) {
    lines.push('source: external skills directory (no download)')
  } else {
    lines.push(`source: ${describeOrigin(snapshot)}`)
    lines.push(
      `pin: ${snapshot.repository ?? 'dotnet/skills'}@${String(snapshot.commit ?? '').slice(0, 12)} (${snapshot.files ?? '?'} files, ${formatBytes(snapshot.bytes)})`,
    )
    lines.push(`cache: ${snapshot.directory}`)
    const state = snapshot.state ?? 'idle'
    const detail = snapshot.installError ?? snapshot.error
    lines.push(
      state === 'failed' || detail ? `status: ${state}${detail ? ` (${detail})` : ''}` : `status: ${state}`,
    )
    if (snapshot.manifestUrl) {
      lines.push(
        snapshot.error
          ? `update: last manifest check failed (${snapshot.error})`
          : `update: checked${snapshot.checkedAt ? ` ${snapshot.checkedAt}` : ' (not yet)'}`,
      )
    }
  }

  const enabled = GROUPS.filter((group) => shared.groups.has(group.id))
  const total = enabled.reduce((sum, group) => sum + group.count, 0)
  lines.push(
    enabled.length === 0
      ? 'groups: none enabled'
      : `groups (${enabled.length}, ${total} skills): ${enabled.map((group) => group.id).join(', ')}`,
  )
  const disabled = GROUPS.filter((group) => !shared.groups.has(group.id))
  if (disabled.length > 0) lines.push(`available but off: ${disabled.map((group) => group.id).join(', ')}`)
  lines.push(
    'Switch a group in Plugins; /dotnet-skills update checks the manifest, /dotnet-skills refresh retries a failed download.',
  )
  return lines.join('\n')
}

function describeOrigin(snapshot) {
  if (snapshot.origin === 'manifest') return `manifest (${snapshot.manifestUrl})`
  if (snapshot.origin === 'bundled') return 'bundled pin'
  return snapshot.origin
}

function firstSource() {
  return shared.sources.values().next().value
}

function firstSnapshot() {
  const source = firstSource()
  return source ? source.snapshot : null
}

/** One snapshot of which groups are loaded, for the Web panel. */
export function groupStatus() {
  return GROUPS.map((group) => ({
    id: group.id,
    count: group.count,
    enabled: shared.groups.has(group.id),
  }))
}

/** The shared source's state, or null when every row reads an external directory. */
export function sourceSnapshot() {
  return firstSnapshot()
}

/** Retry every loaded source's download; returns how many were asked. */
export function retryDownloads() {
  let retried = 0
  for (const source of shared.sources.values()) {
    source.retry()
    retried += 1
  }
  return retried
}

/** Force one manifest check across the loaded rows. */
export async function updateSkills() {
  const source = firstSource()
  if (!source) return { result: 'no-source' }
  return source.check({ force: true })
}

function formatBytes(bytes) {
  if (typeof bytes !== 'number') return '?'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} kB`
  return `${bytes} B`
}
