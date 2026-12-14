# dsh-dotnet-agent-skills

English | [中文](README.zh-CN.md)

The [.NET team's agent skills](https://github.com/dotnet/skills) for DeepSeek Harness, split into
16 independently switchable groups. One group is on by default, so a session pays for the skills it
actually needs instead of every .NET skill at once.

The package ships no skill text. On the first load it downloads the pinned commit from
`dotnet/skills`, verifies it against a byte count and SHA-256 digest, and publishes it under
`$DSH_HOME/cache/dsh-dotnet-agent-skills/<profile>/skills-<digest>`. Every group row reads that one
copy.

## Install

In the Web UI: **Plugins** → **Add plugin** → pick this directory, or install the published
package with the plugin manager (`install_bundle`). Installing links a local checkout, so edits to
this directory take effect at the next profile recomposition.

Only the `dotnet` group (5 skills) is enabled by default. Open **Plugins** and switch on the groups
you want under `.NET agent skills`; each row is its own plugin and its own toggle.

## Groups

| Row | Skills | Focus |
|---|---|---|
| `dotnet` (on) | 5 | C# language patterns, refactoring, breaking changes, MSBuild basics, local SDK setup |
| `dotnet-advanced` | 4 | Scripts, P/Invoke, trusted NuGet publishing, vectorization |
| `dotnet-ai` | 1 | AI/ML technology selection, LLMs, agents, RAG, MCP, ML.NET |
| `dotnet-aspnetcore` | 2 | Web APIs, Blazor Server to web app |
| `dotnet-blazor` | 11 | Components, interactivity, data flow, auth, prerendering |
| `dotnet-data` | 2 | EF Core query optimization, data-driven apps |
| `dotnet-diag` | 7 | Traces, dumps, crash symbolication, microbenchmarks |
| `dotnet-maui` | 8 | Lifecycle, navigation, binding, DI, layout, theming |
| `dotnet-msbuild` | 21 | Build failures, binlogs, performance, items and properties |
| `dotnet-nuget` | 1 | Package management, Central Package Management |
| `dotnet-template-engine` | 6 | Template discovery, authoring, validation |
| `dotnet-test` | 6 | Running, filtering, coverage, testability, review |
| `dotnet-test-migration` | 6 | MSTest, xUnit, NUnit, VSTest migrations |
| `dotnet-upgrade` | 6 | .NET version migrations, nullable, AOT, thread abort |
| `dotnet-winforms` | 1 | WinForms setup, UI, binding, accessibility |
| `dotnet11` | 2 | .NET 11 APIs and language features |

A disabled group registers no skill provider, so its skills disappear from the session catalog.

## How it works

- Each row registers one skill provider with `ctx.skills`. `list()` reads only each `SKILL.md`
  frontmatter; `get()` reads the body when the model calls the `skill` tool, so the full text never
  enters the context up front.
- The first row to load starts one download for all rows. A row disabled later does not trigger
  another download.
- A failed download leaves the catalog empty and logs a warning; the harness keeps working.
  `/dotnet-skills` reports the state, `/dotnet-skills update` checks the manifest, and
  `/dotnet-skills refresh` retries a failed download.
- **Plugin page panel.** The bundle's page under **Plugins** shows a *Skill groups* panel: the
  pinned commit, the cache directory, the download state, the enabled groups with their skill
  counts, and a retry button. The group switches stay right below it.

## Rolling updates without a release

The bundled `pin.json` is the offline baseline. To follow upstream without publishing a new package
version, point a row at a manifest and let the scheduled workflow keep it current:

1. This repository ships `skills-manifest.json` carrying the upstream commit, byte count, file
   count, and SHA-256.
2. [`.github/workflows/refresh-manifest.yml`](<.github/workflows/refresh-manifest.yml>) runs daily
   (and on demand), regenerates that file from `dotnet/skills` main, and commits only when the
   upstream commit or digest changed.
3. A row with `config.source.manifestUrl` checks the manifest in the background. A newer commit is
   downloaded, verified against the manifest's digest, published to its own cache directory, and
   swapped in with one catalog refresh. A failed or malformed check keeps the current commit and
   reports the error in `/dotnet-skills`.

```yaml
- id: dotnet-skills-dotnet
  name: 'dsh-dotnet-agent-skills/dotnet'
  config:
    source:
      manifestUrl: https://raw.githubusercontent.com/xiaolong233/dsh-dotnet-agent-skills/main/skills-manifest.json
      checkIntervalMs: 21600000
```

`/dotnet-skills update` forces a check; `/dotnet-skills` shows the active source and commit. The
manifest's digest is what keeps this safe: trusting the channel means trusting the repository that
publishes it, not the network path.

A machine can also drop a manifest at `$DSH_HOME/dotnet-skills.manifest.json` without editing any
configuration; that file is read when neither `manifestUrl` nor `manifestPath` is set. The last
check is recorded in `$DSH_HOME/cache/dsh-dotnet-agent-skills/state.json`, so the channel can be
inspected without the Web UI.

A running Host checks on its own at `source.checkIntervalMs`, and retries a failed check after
15 minutes; no restart or row toggle is required.

## Configuration

Every row accepts these keys in `cordis.patch.yml`:

| Key | Default | Meaning |
|---|---|---|
| `excludeSkills` | `[]` | Exact skill names this group omits |
| `maxDescriptionChars` | `500` | Cap for each catalog description (3–4000) |
| `mode` | `skills` | `index` registers one group skill whose body indexes the members |
| `skillsDir` | — | Read an already downloaded directory instead of downloading |
| `source.manifestUrl` | — | A `skills-manifest.json` URL to follow upstream without a new release |
| `source.manifestPath` | — | A local `skills-manifest.json` file instead of a URL |
| `source.checkIntervalMs` | `21600000` | Minimum gap between manifest checks (1 minute to 30 days) |
| `source.mirrors` | `[]` | Archive prefixes tried before `https://codeload.github.com` |
| `source.timeoutMs` | `120000` | Download timeout |
| `source.maxArchiveBytes` | `33554432` | Compressed archive limit |

Example: put only the Blazor and MAUI groups on, capped at 300 characters each:

```yaml
- id: dotnet-skills-blazor
  name: 'dsh-dotnet-agent-skills/dotnet-blazor'
  config:
    maxDescriptionChars: 300
- id: dotnet-skills-maui
  name: 'dsh-dotnet-agent-skills/dotnet-maui'
  config:
    maxDescriptionChars: 300
```

The patch inserts every row already; a row you target replaces its whole `config`, so restate any
field you had set.

### Binlog MCP server

The patch also declares `dotnet-skills-binlog-mcp`, disabled: it runs `dotnet dnx
Microsoft.AITools.BinlogMcp` for the upstream binlog skills and needs the .NET SDK 10+ on `PATH`.

### Microsoft Learn MCP server

The upstream README points at the [Microsoft Learn MCP server](https://learn.microsoft.com/en-us/training/support/mcp)
for current documentation and code samples. The patch declares `dotnet-skills-learn-mcp`, enabled,
over streamable HTTP at `https://learn.microsoft.com/api/mcp`; it needs no account or key. A profile
keeps one server per `serverName`, so switch this row off in Plugins when another Microsoft Learn
server already serves the profile.

## Update the pinned skills

```
node scripts/pin.mjs --commit main
```

writes `pin.json`; commit it with the version bump. The downloader verifies whatever the pin says.

## Development

| Command | What it does |
|---|---|
| `node scripts/check.mjs` | Loads every runtime module and cross-checks the group table, the bundle patch, and the package exports |
| `npm test` | Unit tests for the frontmatter parser, digest, provider, command, panel routes, and client registration; `test/live-cache.test.mjs` also runs against this machine's downloaded cache and skips when there is none |
| `node scripts/generate.mjs` | Regenerates the group entries, locales, and icons after editing `lib/groups.js` |
| `node scripts/pin.mjs --commit main` | Re-pins `dotnet/skills` |
| `node scripts/manifest-ci.mjs` | Regenerates `skills-manifest.json`; prints "unchanged" and writes nothing when upstream did not move |
| `node scripts/manifest-ci.mjs --from-pin` | Bootstraps the manifest from the bundled pin without network |
| `node scripts/selftest-download.mjs` | Runs the real download and verification into a workspace-local `.cache-selftest` |

## Versioning

The plugin version and the skill content are separate channels. The plugin follows semantic
versioning:

- **MAJOR** — a row id, config key, or the bundle patch contract changes incompatibly.
- **MINOR** — a new group definition, MCP row, command, panel feature, or manifest field, or a
  default that changes behavior.
- **PATCH** — fixes, documentation, and a `pin.json` refresh that carries no code change.

Rolling skill updates through `skills-manifest.json` never need a version bump: the manifest is
the content channel, the version is the code channel. To release, raise `version` in
`package.json`, add the matching `## [x.y.z]` section to `CHANGELOG.md`, commit, then tag
`vX.Y.Z` and push the tag. The `release` workflow checks that the tag equals the package version,
runs the checks, packs the tarball, creates a GitHub release, and publishes to npm only when the
`NPM_TOKEN` secret is configured. `engines.dsh` tracks the running Harness version; raise it when
a release depends on newer DSH APIs.

## Publishing to npm

npm supports only Granular Access Tokens since November 2025 (Classic and Automation tokens were
removed), and direct publishing with a granular token is scheduled to be removed in January 2027;
prefer Trusted Publishing (OIDC) for the long term.

- Token: npmjs.com → Access Tokens → Generate New Token, set Packages and scopes to
  *Read and write (publish and stage)* for this package, then add the token as the repository
  secret `NPM_TOKEN`. The release workflow publishes with `npm publish --provenance` when it is
  present.
- Trusted publishing (recommended): after the first publish, open the package on npmjs.com →
  Settings → Trusted Publishing and add GitHub Actions (repository
  `xiaolong233/dsh-dotnet-agent-skills`, workflow `release.yml`, environment `Default`). Without
  `NPM_TOKEN` the workflow publishes through OIDC; the GitHub environment and npm's environment
  name must be the same. Node 24's npm 11.5.1 or later is required. A fork that should not publish
  adds the secret `NPM_SKIP_PUBLISH=true`.

## Limits

- The skill content is upstream's, unmodified. DeepSeek Harness caps each catalog description at
  `catalogDescriptionMaxLength` (500 by default), and most upstream descriptions are longer, so
  trailing guidance such as "Do NOT use for…" can be truncated. Turn groups on per project, or use
  `mode: index`, to keep the catalog small.
- The upstream `*.agent.md` custom agents and the Roslyn LSP declaration are not portable to
  DeepSeek Harness and are not installed by this plugin.
- Switching a row mid-session appends one replacement catalog message. Prefer switching between
  sessions.

## License

Plugin: MIT. Skill content: MIT, .NET Foundation and contributors. See `NOTICE`.
