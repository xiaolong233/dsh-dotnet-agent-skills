import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { PIN } from './pin.js'
import { cacheDirFor } from './paths.js'
import { acquireInstall } from './install.js'
import { createProvider } from './provider.js'
import { registerStatusCommand, trackGroup } from './command.js'
import { GROUPS } from './groups.js'

const nodeFs = {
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

/**
 * Build the plugin entry of one group row.
 *
 * Every row shares one download for the pinned commit through `lib/install.js`
 * and registers exactly one skill provider, so disabling the row removes just
 * that group from the session catalog.
 */
export function createGroupPlugin(groupId) {
  return function apply(ctx, config = {}) {
    const meta = GROUPS.find((group) => group.id === groupId)
    if (!meta) throw new Error(`unknown dotnet-agent-skills group "${groupId}"`)

    const profile = typeof ctx.get === 'function' ? ctx.get('profileContext')?.name : undefined
    const externalDirectory = typeof config.skillsDir === 'string' && config.skillsDir !== ''
    const directory = externalDirectory ? config.skillsDir : cacheDirFor(PIN, process.env, profile)
    const install = externalDirectory
      ? { state: 'ready', error: null, directory, retry() {}, release() {} }
      : acquireInstall(PIN, {
          directory,
          fs: nodeFs,
          fetchImpl: (input, init) => fetch(input, init),
          urls: mirrorsOf(config),
          timeoutMs: config.source?.timeoutMs,
          maxArchiveBytes: config.source?.maxArchiveBytes,
          log: ctx.logger,
        })

    if (!externalDirectory) install.start()

    ctx.effect(() => trackGroup(groupId, externalDirectory ? null : install))
    ctx.effect(() => () => install.release())

    ctx.effect(() =>
      ctx.skills.registerProvider((control) => {
        if (!externalDirectory) install.subscribe(() => control.invalidate())
        return createProvider({
          id: groupId,
          title: meta.title.en,
          directory,
          config,
          logger: ctx.logger,
        })
      }),
    )

    ctx.effect(() => registerStatusCommand(ctx))
  }
}

function mirrorsOf(config) {
  const configured = config.source?.mirrors ?? config.mirrors
  if (!Array.isArray(configured)) return []
  return configured.filter((url) => typeof url === 'string' && /^https?:\/\//.test(url))
}
