import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { acquireSource } from './source.js'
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
  readFile: (path) => readFile(path, 'utf8'),
  writeFile: (path, data) => writeFile(path, data),
  rename: (from, to) => rename(from, to),
  remove: (path) => rm(path, { recursive: true, force: true }),
}

/** One source for every row of this plugin in this process. */
const SOURCE_KEY = 'dsh-dotnet-agent-skills'

/**
 * Build the plugin entry of one group row.
 *
 * Every row shares one source: the bundled pin's verified cache is available
 * immediately, and an optional manifest check may swap in a newer upstream
 * commit in the background, which invalidates the catalog exactly once.
 */
export function createGroupPlugin(groupId) {
  return function apply(ctx, config = {}) {
    const meta = GROUPS.find((group) => group.id === groupId)
    if (!meta) throw new Error(`unknown dotnet-agent-skills group "${groupId}"`)

    const externalDirectory = typeof config.skillsDir === 'string' && config.skillsDir !== ''
    const profile = typeof ctx.get === 'function' ? ctx.get('profileContext')?.name : undefined
    const source = externalDirectory ? externalSource(config.skillsDir) : acquireSource({
      key: SOURCE_KEY,
      profile,
      config,
      fs: nodeFs,
      fetchImpl: (input, init) => fetch(input, init),
      log: ctx.logger,
    })

    // Rows are independent; the first enabled one starts the shared download
    // and the shared manifest check. Both are idempotent.
    if (!externalDirectory) void source.check()

    ctx.effect(() => trackGroup(groupId, source))
    ctx.effect(() => () => source.release())

    ctx.effect(() =>
      ctx.skills.registerProvider((control) => {
        source.subscribe(() => control.invalidate())
        return createProvider({
          id: groupId,
          title: meta.title.en,
          source,
          config,
          logger: ctx.logger,
        })
      }),
    )

    ctx.effect(() => registerStatusCommand(ctx))
  }
}

/** A row configured with `skillsDir` reads that directory and never downloads. */
function externalSource(directory) {
  return {
    refs: 1,
    directory,
    get snapshot() {
      return {
        origin: 'external',
        repository: null,
        commit: null,
        sha256: null,
        bytes: null,
        files: null,
        directory,
        state: 'ready',
        installError: null,
        error: null,
        checking: false,
        checkedAt: null,
        manifestUrl: '',
      }
    },
    subscribe() {
      return () => {}
    },
    retry() {},
    async check() {
      return { result: 'external' }
    },
    release() {},
  }
}
