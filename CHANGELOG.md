# Changelog

[中文](CHANGELOG.zh-CN.md)

All notable changes to this plugin are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [0.2.2] - 2026-12-14

### Fixed

- The release job now runs in the `Default` GitHub environment, matching the npm trusted
  publisher's environment name, and publishes through OIDC whenever `NPM_TOKEN` is absent. The
  earlier run skipped npm publishing because the toggle was an environment-scoped variable the job
  could not see.

### Changed

- npm publishing no longer depends on a repository variable; `NPM_SKIP_PUBLISH=true` (a secret)
  opts a fork out of publishing.

## [0.2.1] - 2026-12-14

### Fixed

- The release workflow is idempotent: an existing GitHub release gets its tarball replaced instead
  of failing the run, and an npm version that is already published is skipped.
- The npm publishing docs describe the current token model (granular tokens, staged publishing,
  trusted publishing).

## [0.2.0] - 2026-12-14

### Added

- Rolling skill updates without a release: `source.manifestUrl`, `source.manifestPath`, and the
  default `$DSH_HOME/dotnet-skills.manifest.json`; a periodic background check with a 15-minute
  retry after a failure; diagnostics in `$DSH_HOME/cache/dsh-dotnet-agent-skills/state.json`.
- `skills-manifest.json` plus the scheduled `refresh-manifest` workflow that regenerates it from
  `dotnet/skills` main and commits only when the upstream commit or digest changes.
- `/dotnet-skills update` and the panel's "Check for updates" control.
- Microsoft Learn MCP server row (streamable HTTP, enabled by default) and the binlog MCP row
  (disabled by default).
- Plugin-page "Skill groups" panel on the bundle's page: pin, cache directory, source, enabled
  groups, retry and update buttons.
- Index (`router`) mode: one group skill whose body lists its member skill files.
- Chinese README, Chinese plugin detail page, `CHANGELOG.zh-CN.md`, release workflow.

### Fixed

- The download staging directory creates parent directories before writing, so the first download
  no longer fails with `ENOENT`.
- The client half attaches to a bare package-root row; a subpath row never loaded the panel.
- `ctx.commands` is read through `ctx.get` so the UI row activates without an undeclared injection.

## [0.1.0] - 2026-12-14

### Added

- 16 independently switchable skill groups from `dotnet/skills` (89 skills), only `dotnet` enabled
  by default.
- Pinned download from GitHub with byte-count and SHA-256 verification, cached per profile.
- `/dotnet-skills` status command, per-group `excludeSkills`, description length cap, `skillsDir`,
  mirrors, and offline support.
- MIT license, NOTICE, English documentation, CI workflow, and unit tests.
