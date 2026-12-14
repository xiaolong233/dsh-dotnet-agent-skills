// A deliberately small YAML frontmatter reader.
//
// Skills in dotnet/skills use only scalars: plain, quoted, and block (`>`/`|`)
// descriptions, plus simple keys such as `name`, `description`, and `license`.
// Anything nested or unsupported is ignored rather than guessed at.

const DELIMITER = '---'

/**
 * @param {string} text
 * @returns {{ data: Record<string, string>, body: string }}
 */
export function parseFrontmatter(text) {
  const normalized = text.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  if (lines[0]?.trim() !== DELIMITER) return { data: {}, body: normalized }

  let closing = -1
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index].trim() === DELIMITER) {
      closing = index
      break
    }
  }
  if (closing === -1) return { data: {}, body: normalized }

  const data = parseMapping(lines.slice(1, closing))
  const body = lines
    .slice(closing + 1)
    .join('\n')
    .replace(/^\n/, '')
  return { data, body }
}

function parseMapping(lines) {
  const data = {}
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue
    if (/^\s/.test(line)) continue // nested value of a key we do not read
    const match = /^([A-Za-z0-9_$][\w$.-]*)\s*:\s*(.*)$/.exec(line)
    if (!match) continue
    const [, key, rawValue] = match
    const value = rawValue.trim()

    if (value === '|' || value === '|-' || value === '|+' || value === '>' || value === '>-' || value === '>+') {
      const block = []
      let blockIndent = -1
      let cursor = index + 1
      for (; cursor < lines.length; cursor += 1) {
        const candidate = lines[cursor]
        if (candidate.trim() === '') {
          block.push('')
          continue
        }
        const indent = candidate.length - candidate.trimStart().length
        if (indent === 0) break
        if (blockIndent === -1) blockIndent = indent
        block.push(candidate.slice(Math.min(blockIndent, indent)))
      }
      index = cursor - 1
      data[key] = value.startsWith('|') ? block.join('\n').replace(/\n+$/, '') : fold(block)
      continue
    }

    data[key] = unquote(value)
  }
  return data
}

function fold(lines) {
  const result = []
  let previousBlank = false
  for (const line of lines) {
    if (line === '') {
      result.push('\n')
      previousBlank = true
      continue
    }
    if (result.length > 0 && !previousBlank) result.push(' ')
    result.push(line)
    previousBlank = false
  }
  return result.join('').replace(/\n+$/, '')
}

function unquote(value) {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'")
  }
  return value
}
