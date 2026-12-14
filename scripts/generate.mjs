#!/usr/bin/env node
// Generate the per-row entry modules, locale files, and icons from lib/groups.js.
//
//   node scripts/generate.mjs
//
// Generated files are committed; run this after changing the group table.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GROUPS } from '../lib/groups.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const PALETTE = {
  dotnet: { accent: '#7DD3FC', glyph: 'C#' },
  'dotnet-advanced': { accent: '#A78BFA', glyph: 'ADV' },
  'dotnet-ai': { accent: '#F472B6', glyph: 'AI' },
  'dotnet-aspnetcore': { accent: '#38BDF8', glyph: 'ASP' },
  'dotnet-blazor': { accent: '#C084FC', glyph: 'BZR' },
  'dotnet-data': { accent: '#34D399', glyph: 'DB' },
  'dotnet-diag': { accent: '#FBBF24', glyph: 'DIA' },
  'dotnet-maui': { accent: '#FB7185', glyph: 'MUI' },
  'dotnet-msbuild': { accent: '#F97316', glyph: 'MSB' },
  'dotnet-nuget': { accent: '#60A5FA', glyph: 'NUG' },
  'dotnet-template-engine': { accent: '#2DD4BF', glyph: 'TPL' },
  'dotnet-test': { accent: '#4ADE80', glyph: 'TST' },
  'dotnet-test-migration': { accent: '#A3E635', glyph: 'MIG' },
  'dotnet-upgrade': { accent: '#FCD34D', glyph: 'UP' },
  'dotnet-winforms': { accent: '#93C5FD', glyph: 'WF' },
  dotnet11: { accent: '#E879F9', glyph: '11' },
}

function write(relative, contents) {
  const target = join(root, relative)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, contents, 'utf8')
}

function icon(label, accent, glyph, fontSize = 17) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="${label}">
  <rect width="64" height="64" rx="14" fill="#0B1220"/>
  <rect x="6" y="6" width="52" height="52" rx="11" fill="#13233A" stroke="#2A4A73" stroke-width="1.5"/>
  <path d="M14 44h36" stroke="${accent}" stroke-opacity="0.28" stroke-width="1.5"/>
  <text x="32" y="38" font-family="Segoe UI, Arial, sans-serif" font-size="${fontSize}" font-weight="700" fill="${accent}" text-anchor="middle">${glyph}</text>
</svg>
`
}

for (const group of GROUPS) {
  write(
    `groups/${group.id}.js`,
    `import { createGroupPlugin } from '../lib/group.js'\n\nexport const inject = ['skills']\nexport const apply = createGroupPlugin('${group.id}')\n`,
  )

  write(
    `locales/${group.id}/en.json`,
    `${JSON.stringify(
      {
        meta: {
          title: group.title.en,
          description: `${group.description.en} Enables ${group.count} .NET skills in the session catalog.`,
        },
      },
      null,
      2,
    )}\n`,
  )

  write(
    `locales/${group.id}/zh.json`,
    `${JSON.stringify(
      {
        meta: {
          title: group.title.zh,
          description: `${group.description.zh} 在会话技能目录中加入 ${group.count} 个 .NET 技能。`,
        },
      },
      null,
      2,
    )}\n`,
  )

  const { accent, glyph } = PALETTE[group.id]
  write(`assets/icons/${group.id}.svg`, icon(group.title.en, accent, glyph, glyph.length > 2 ? 14 : 18))
}

write(
  'locale/en.json',
  `${JSON.stringify(
    {
      meta: {
        title: '.NET agent skills',
        description:
          "The .NET team's agent skills as independently switchable groups, downloaded from dotnet/skills at a pinned commit.",
        detail: 'docs/DETAIL.md',
      },
    },
    null,
    2,
  )}\n`,
)

write(
  'locale/zh.json',
  `${JSON.stringify(
    {
      meta: {
        title: '.NET 智能体技能',
        description: '把 .NET 团队的智能体技能拆成可独立开关的分组，按钉住的 commit 从 dotnet/skills 下载。',
        detail: 'docs/DETAIL.md',
      },
    },
    null,
    2,
  )}\n`,
)

write('assets/icons/bundle.svg', icon('.NET agent skills', '#7DD3FC', '.NET', 13))

process.stdout.write(`generated ${GROUPS.length} group entries, locales, and icons\n`)
