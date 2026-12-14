# .NET agent skills

The .NET team publishes 89 coding-agent skills for C#, .NET, MSBuild, Blazor, MAUI, diagnostics,
testing, and upgrades. This bundle brings them to the Harness as 16 independently switchable
groups, so a session loads only the groups you turn on.

## What you get

- **One row per group.** Each row registers its own skill provider. Disable a row in Plugins and
  its skills leave the session catalog.
- **Progressive loading.** The catalog shows a name and a short description. The full instructions
  enter the context only when the model loads one skill with the `skill` tool.
- **One verified download.** The first enabled row downloads the pinned commit from
  `dotnet/skills`, checks its byte count and SHA-256 digest, and publishes it under
  `$DSH_HOME/cache/dsh-dotnet-agent-skills/<profile>/skills-<digest>`. Every row reads that copy.
- **`/dotnet-skills`.** Shows the pin, the cache path, the download state, and the enabled groups;
  `/dotnet-skills refresh` retries a failed download.
- **A panel on this page.** It reports the pinned commit, the cache directory, the download state,
  and every enabled group with its skill count, plus a retry button. The group switches are listed
  just below it.

## Choosing groups

Only `dotnet` is on after installation: five core skills and roughly 700 catalog tokens. The full
set is about 11,000 catalog tokens per session, so turn on what a project needs — `dotnet-diag` for
performance work, `dotnet-msbuild` for build investigations, `dotnet-blazor` for UI work — and
prefer switching between sessions rather than mid-session.

## Optional binlog MCP server

The bundle declares a disabled MCP row for the upstream binlog tooling. Turn it on only when the
.NET SDK 10 or later is on `PATH`; it runs `dotnet dnx Microsoft.AITools.BinlogMcp` on first use.

## Limitations

- The upstream `*.agent.md` custom agents and its Roslyn language-server declaration are not
  portable and are not part of this plugin.
- Skill text is unmodified. Harness caps catalog descriptions at 500 characters by default, so long
  upstream descriptions can lose their trailing exclusion hints.
- The pinned skills update only when the plugin version changes; there is no background refresh.

Everything this page describes is implemented by the plugin. Upstream skill content belongs to the
.NET Foundation and contributors and is licensed under MIT.
