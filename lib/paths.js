import { homedir } from 'node:os'
import { join } from 'node:path'

/** The Harness config root; mirrors how DSH resolves `$DSH_HOME`. */
export function dshHome(env = process.env) {
  const configured = env.DSH_HOME?.trim()
  return configured ? configured : join(homedir(), '.dsh')
}

export function profileName(env = process.env) {
  return env.DSH_PROFILE?.trim() ?? ''
}

export function cacheRoot(env = process.env) {
  return join(dshHome(env), 'cache', 'dsh-dotnet-agent-skills')
}

/** A local manifest a machine may drop in without editing any configuration. */
export function defaultManifestPath(env = process.env) {
  return join(dshHome(env), 'dotnet-skills.manifest.json')
}

/** Diagnostics for the last manifest check, readable without the Web panel. */
export function manifestStateFile(env = process.env) {
  return join(cacheRoot(env), 'state.json')
}

/**
 * One directory per pinned digest, nested under the profile so two profiles
 * never share a partially written download.
 */
export function cacheDirFor(pin, env = process.env, profile = profileName(env)) {
  const name = `skills-${pin.sha256.slice(0, 16)}`
  return profile ? join(cacheRoot(env), profile, name) : join(cacheRoot(env), name)
}
