import { readFileSync } from 'node:fs'

/** The pinned upstream commit, kept beside this module so packaging cannot lose it. */
export const PIN = JSON.parse(readFileSync(new URL('../pin.json', import.meta.url), 'utf8'))
