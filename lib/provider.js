import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseFrontmatter } from './frontmatter.js'

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const DEFAULT_MAX_DESCRIPTION = 500
const RANK = 400

/**
 * One skill provider for one upstream group.
 *
 * The provider reads the published cache on every call: a missing directory is
 * a complete-but-empty catalog (the download is still running), and the row
 * invalidates the catalog when the download finishes, so the skills appear as
 * one replacement catalog instead of blocking the first turn.
 */
export function createProvider({ id, title, directory, source, config = {}, logger }) {
  const providerName = `dotnet-agent-skills-${id}`
  const maxDescriptionChars = clamp(config.maxDescriptionChars, 3, 4000, DEFAULT_MAX_DESCRIPTION)
  const excluded = new Set(Array.isArray(config.excludeSkills) ? config.excludeSkills : [])
  const mode = config.mode === 'index' ? 'index' : 'skills'
  // The source may swap directories when a newer manifest installs, so read it
  // on every call instead of capturing one path at activation.
  const activeDirectory = () => (source === undefined ? directory : source.directory)
  const groupDirectory = () => join(activeDirectory(), 'plugins', id)

  async function scan() {
    let entries
    try {
      entries = await readdir(join(groupDirectory(), 'skills'), { withFileTypes: true })
    } catch (error) {
      if (error && error.code === 'ENOENT') return []
      throw error
    }
    const skills = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const skillDirectory = join(groupDirectory(), 'skills', entry.name)
      const file = join(skillDirectory, 'SKILL.md')
      let text
      try {
        text = await readFile(file, 'utf8')
      } catch {
        continue
      }
      const parsed = parseFrontmatter(text)
      const name = (parsed.data.name ?? entry.name).trim()
      if (!NAME_PATTERN.test(name) || excluded.has(name)) continue
      const description = normalizeDescription(parsed.data.description, maxDescriptionChars)
      if (description === '') continue
      skills.push({ name, description, directory: skillDirectory, file })
    }
    skills.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0))
    return skills
  }

  return {
    name: providerName,

    async list() {
      const skills = await scan()
      if (mode === 'index') {
        if (skills.length === 0) return { candidates: [], complete: true }
        return {
          candidates: [
            {
              name: id,
              description: indexDescription(title, skills.length),
              invocation: { modelInvocable: true, userInvocable: true },
              source: 'dotnet-skills',
              provider: providerName,
              resourceBase: { kind: 'directory', path: groupDirectory() },
              rank: RANK,
              locator: { kind: 'index' },
            },
          ],
          complete: true,
        }
      }
      const candidates = skills.map((skill) => ({
        name: skill.name,
        description: skill.description,
        path: skill.file,
        invocation: { modelInvocable: true, userInvocable: true },
        source: 'dotnet-skills',
        provider: providerName,
        resourceBase: { kind: 'directory', path: skill.directory },
        rank: RANK,
        locator: { kind: 'skill', file: skill.file, directory: skill.directory },
      }))
      return { candidates, complete: true }
    },

    async get(candidate) {
      if (candidate.locator?.kind === 'index') {
        const skills = await scan()
        return {
          ...candidate,
          content: indexBody(title, id, skills),
        }
      }
      const file = candidate.locator?.file
      if (typeof file !== 'string') return undefined
      const text = await readFile(file, 'utf8')
      const body = parseFrontmatter(text).body
      if (body.trim() === '') return undefined
      return {
        ...candidate,
        content: body,
      }
    },
  }
}

function clamp(value, minimum, maximum, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(maximum, Math.max(minimum, Math.trunc(number)))
}

function normalizeDescription(raw, maximum) {
  if (typeof raw !== 'string') return ''
  const collapsed = raw.replace(/\s+/g, ' ').trim()
  if (collapsed.length <= maximum) return collapsed
  const cut = collapsed.slice(0, maximum - 1)
  const boundary = cut.lastIndexOf(' ')
  return `${(boundary > maximum * 0.6 ? cut.slice(0, boundary) : cut).trimEnd()}…`
}

function indexDescription(title, count) {
  return `${title}: ${count} upstream .NET skills. Load this skill to receive the group index, then read the one skill file the task needs.`
}

function indexBody(title, id, skills) {
  const lines = [
    `# ${title}`,
    '',
    `This group contains ${skills.length} .NET skills from the upstream \`dotnet/skills\` repository.`,
    'Read the body of exactly one skill file before acting; do not read the whole list.',
    '',
    '| Skill | When it applies | File |',
    '| --- | --- | --- |',
  ]
  for (const skill of skills) {
    lines.push(`| \`${skill.name}\` | ${escapeCell(skill.description)} | \`${relativeFile(id, skill.name)}\` |`)
  }
  lines.push(
    '',
    'Resolve the relative path above against the base directory reported with this skill, read that `SKILL.md`, and follow its instructions.',
  )
  return lines.join('\n')
}

function relativeFile(id, name) {
  return `plugins/${id}/skills/${name}/SKILL.md`
}

function escapeCell(text) {
  return text.replace(/\|/g, '\\|')
}
