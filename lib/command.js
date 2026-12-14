import { PIN } from './pin.js'
import { GROUPS } from './groups.js'

/**
 * The `/dotnet-skills` command is one host command shared by every group row.
 * Rows register and unregister through this refcount so the command exists
 * while at least one row is loaded.
 */
const shared = {
  refs: 0,
  groups: new Set(),
  installs: new Map(),
  commands: null,
  disposer: null,
}

export function trackGroup(groupId, install) {
  shared.groups.add(groupId)
  if (install) shared.installs.set(groupId, install)
  return () => {
    shared.groups.delete(groupId)
    shared.installs.delete(groupId)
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
      description: 'Show the .NET agent skills status',
      input: { hint: '[refresh]' },
      handler: ({ rawInput }) => {
        const action = typeof rawInput === 'string' ? rawInput.trim().toLowerCase() : ''
        if (action === 'refresh') {
          const installs = [...shared.installs.values()]
          for (const install of installs) install.retry()
          return {
            kind: 'success',
            text:
              installs.length === 0
                ? 'The .NET skills read an external directory; nothing to download.'
                : 'Retrying the pinned download in the background. Run /dotnet-skills again to check.',
          }
        }
        if (action !== '') {
          return { kind: 'error', text: 'Usage: /dotnet-skills [refresh]' }
        }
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

function statusText() {
  const lines = [
    '.NET agent skills',
    `pin: ${PIN.repository}@${PIN.commit.slice(0, 12)} (${PIN.files} files, ${formatBytes(PIN.bytes)})`,
  ]

  const install = shared.installs.values().next().value
  if (!install) {
    lines.push('source: external skills directory (no download)')
  } else {
    const state = install.state
    lines.push(`cache: ${install.directory}`)
    lines.push(
      state === 'ready'
        ? 'status: ready'
        : state === 'downloading'
          ? 'status: downloading'
          : state === 'failed'
            ? `status: failed (${install.error instanceof Error ? install.error.message : String(install.error)})`
            : 'status: idle',
    )
  }

  const enabled = GROUPS.filter((group) => shared.groups.has(group.id))
  const total = enabled.reduce((sum, group) => sum + group.count, 0)
  if (enabled.length === 0) {
    lines.push('groups: none enabled')
  } else {
    lines.push(`groups (${enabled.length}, ${total} skills): ${enabled.map((group) => group.id).join(', ')}`)
  }

  const disabled = GROUPS.filter((group) => !shared.groups.has(group.id))
  if (disabled.length > 0) {
    lines.push(`available but off: ${disabled.map((group) => group.id).join(', ')}`)
  }
  lines.push('Switch a group on or off in Plugins, or run /dotnet-skills refresh to retry a failed download.')
  return lines.join('\n')
}

/** One snapshot of which groups are loaded, for the Web panel. */
export function groupStatus() {
  return GROUPS.map((group) => ({
    id: group.id,
    count: group.count,
    enabled: shared.groups.has(group.id),
  }))
}

/** The shared download's state, or null when every row reads an external directory. */
export function installSnapshot() {
  const install = shared.installs.values().next().value
  if (!install) return null
  return {
    state: install.state,
    error: install.error instanceof Error ? install.error.message : null,
    directory: install.directory,
  }
}

/** Retry every loaded row's download; returns how many installs were asked. */
export function retryDownloads() {
  let retried = 0
  for (const install of shared.installs.values()) {
    install.retry()
    retried += 1
  }
  return retried
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} kB`
  return `${bytes} B`
}
