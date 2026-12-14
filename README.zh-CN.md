# dsh-dotnet-agent-skills

[English](README.md) | 中文

把 [.NET 团队的智能体技能](https://github.com/dotnet/skills) 接入 DeepSeek Harness，拆成 16 个
可独立开关的分组。默认只开启一个分组，因此每次会话只为真正需要的技能付出目录 token，而不是一次性
加载全部 .NET 技能。

本包不包含任何技能正文。首次加载时从 `dotnet/skills` 下载钉住的 commit，用字节数与 SHA-256 摘要
校验，然后发布到 `$DSH_HOME/cache/dsh-dotnet-agent-skills/<profile>/skills-<digest>`。所有分组行
共用这一份副本。

## 安装

在 Web 界面：**Plugins** → **Add plugin** → 选择本目录；或者用插件管理器（`install_bundle`）安装
已发布的包。从本地目录安装会链接当前 checkout，因此对目录的修改会在下次 profile 重新组合时生效。

默认只启用 `dotnet` 分组（5 个技能）。打开 **Plugins**，在 `.NET agent skills` 下按需开启其它
分组；每一行都是独立插件、独立开关。

## 分组

| 行 | 技能数 | 覆盖范围 |
|---|---|---|
| `dotnet`（默认开） | 5 | C# 语言模式、重构、破坏性变更、MSBuild 基础、本地 SDK 配置 |
| `dotnet-advanced` | 4 | 脚本、P/Invoke、NuGet 可信发布、向量化 |
| `dotnet-ai` | 1 | AI/ML 技术选型、LLM、代理、RAG、MCP、ML.NET |
| `dotnet-aspnetcore` | 2 | Web API、Blazor Server 迁移为 Web 应用 |
| `dotnet-blazor` | 11 | 组件、交互性、数据流、认证、预渲染 |
| `dotnet-data` | 2 | EF Core 查询优化、数据驱动应用 |
| `dotnet-diag` | 7 | Trace、转储、崩溃符号化、微基准 |
| `dotnet-maui` | 8 | 生命周期、导航、绑定、依赖注入、布局、主题 |
| `dotnet-msbuild` | 21 | 构建失败、binlog、性能、Item 与 Property |
| `dotnet-nuget` | 1 | 包管理、中央包管理（CPM） |
| `dotnet-template-engine` | 6 | 模板发现、编写、校验 |
| `dotnet-test` | 6 | 运行、筛选、覆盖率、可测试性、评审 |
| `dotnet-test-migration` | 6 | MSTest、xUnit、NUnit、VSTest 迁移 |
| `dotnet-upgrade` | 6 | .NET 版本迁移、可空引用、AOT、Thread.Abort |
| `dotnet-winforms` | 1 | WinForms 项目、UI、绑定、无障碍 |
| `dotnet11` | 2 | .NET 11 API 与语言特性 |

被禁用的分组不会注册技能提供者，其技能随即从会话目录中消失。

## 工作原理

- 每一行向 `ctx.skills` 注册一个技能提供者。`list()` 只读取 `SKILL.md` 的 frontmatter；模型调用
  `skill` 工具时 `get()` 才读取正文，因此完整内容不会提前进入上下文。
- 最先加载的行启动一次下载，供所有行共用；之后再禁用某行不会触发新的下载。
- 下载失败会让目录为空并记录警告，Harness 本身照常工作。`/dotnet-skills` 报告状态，
  `/dotnet-skills update` 检查清单，`/dotnet-skills refresh` 重试失败的下载。
- **插件页状态面板。** **Plugins** 中本包页面会显示 *Skill groups* 面板：钉住的 commit、缓存
  目录、下载状态、已启用分组及技能数，以及重试按钮；分组开关就在其下方。

## 不发版的滚动更新

包内的 `pin.json` 是离线基线。若想不发布新版本就跟进上游，把某一行指向清单，让定时工作流保持清单
最新：

1. 本仓库随附 `skills-manifest.json`，记录上游 commit、字节数、文件数与 SHA-256。
2. [`.github/workflows/refresh-manifest.yml`](<.github/workflows/refresh-manifest.yml>) 每天（也可
   手动触发）从 `dotnet/skills` 的 main 重新生成该文件，只有上游 commit 或摘要变化时才提交。
3. 配置了 `config.source.manifestUrl` 的行会在后台检查清单。发现更新的 commit 后，下载、按清单
   摘要校验、发布到独立缓存目录，并以一次 catalog 刷新完成切换。检查失败或清单非法时保留当前
   commit，并在 `/dotnet-skills` 中报告错误。

```yaml
- id: dotnet-skills-dotnet
  name: 'dsh-dotnet-agent-skills/dotnet'
  config:
    source:
      manifestUrl: https://raw.githubusercontent.com/xiaolong233/dsh-dotnet-agent-skills/main/skills-manifest.json
      checkIntervalMs: 21600000
```

`/dotnet-skills update` 强制检查，`/dotnet-skills` 显示当前来源与 commit。清单里的摘要是安全性的
关键：信任这条通道等于信任发布清单的仓库，而不是信任网络路径。

也可以在**不改任何配置**的情况下，把清单放到 `$DSH_HOME/dotnet-skills.manifest.json`：当
`manifestUrl` 与 `manifestPath` 都未设置时会读取该文件。最近一次检查记录在
`$DSH_HOME/cache/dsh-dotnet-agent-skills/state.json`，无需 Web 界面也能排查。

运行中的 Harness 会按 `source.checkIntervalMs` 自行检查；检查失败后 15 分钟重试，无需重启或
切换分组。

## 配置

每个行都接受 `cordis.patch.yml` 中的这些键：

| 键 | 默认值 | 含义 |
|---|---|---|
| `excludeSkills` | `[]` | 该分组要排除的技能名（精确匹配） |
| `maxDescriptionChars` | `500` | 每条目录描述的上限（3–4000） |
| `mode` | `skills` | 设为 `index` 时只注册一个分组技能，其正文索引组内成员 |
| `skillsDir` | — | 直接读取已下载目录，不再下载 |
| `source.manifestUrl` | — | `skills-manifest.json` 的 URL，用于不发版跟进上游 |
| `source.manifestPath` | — | 本地 `skills-manifest.json` 文件，替代 URL |
| `source.checkIntervalMs` | `21600000` | 两次清单检查的最小间隔（1 分钟–30 天） |
| `source.mirrors` | `[]` | 在 `https://codeload.github.com` 之前尝试的归档前缀 |
| `source.timeoutMs` | `120000` | 下载超时 |
| `source.maxArchiveBytes` | `33554432` | 压缩归档大小上限 |

示例：只开 Blazor 与 MAUI，并把描述压到 300 字符：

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

补丁已经插入了全部行；命中某行会**整体替换**其 `config`，因此要把需要的字段一并写全。

### Binlog MCP 服务器

补丁还声明了默认关闭的 `dotnet-skills-binlog-mcp`：它为上游 binlog 技能运行
`dotnet dnx Microsoft.AITools.BinlogMcp`，需要 `PATH` 中有 .NET SDK 10 或更高版本。

### Microsoft Learn MCP 服务器

上游 README 建议接入 [Microsoft Learn MCP 服务器](https://learn.microsoft.com/en-us/training/support/mcp)
获取最新文档与代码示例。补丁声明了默认开启的 `dotnet-skills-learn-mcp`，通过 streamable HTTP
连接 `https://learn.microsoft.com/api/mcp`，不需要账号或密钥。同一 profile 内每个 `serverName`
只能有一个服务器，若已有其它 Microsoft Learn 服务器，在 Plugins 中关闭本行即可。

## 更新钉住的技能

```
node scripts/pin.mjs --commit main
```

会写入 `pin.json`，随版本号一起提交。下载器只认这个 pin 记录的摘要。

## 开发

| 命令 | 作用 |
|---|---|
| `node scripts/check.mjs` | 加载全部运行时模块，并交叉检查分组表、补丁与包导出 |
| `npm test` | frontmatter 解析、摘要、provider、命令、面板路由与客户端注册的单测；`test/live-cache.test.mjs` 还会针对本机已下载缓存运行，无缓存时自动跳过 |
| `node scripts/generate.mjs` | 修改 `lib/groups.js` 后重新生成分组入口、locale 与图标 |
| `node scripts/pin.mjs --commit main` | 重新钉住 `dotnet/skills` |
| `node scripts/manifest-ci.mjs` | 重新生成 `skills-manifest.json`；上游未变化时输出 “unchanged” 且不写文件 |
| `node scripts/manifest-ci.mjs --from-pin` | 不联网，从包内 pin 生成清单 |
| `node scripts/selftest-download.mjs` | 在工作区内的 `.cache-selftest` 走一遍真实下载与校验 |

## 版本号

插件版本与技能内容是两条独立通道。插件遵循语义化版本：

- **MAJOR**——行 id、配置键或 bundle 补丁契约发生不兼容变化；
- **MINOR**——新增分组定义、MCP 行、命令、面板功能或清单字段，或改变行为的默认值；
- **PATCH**——修复、文档，以及不含代码变更的 `pin.json` 刷新。

通过 `skills-manifest.json` 的滚动技能更新从不需要改版本号：清单是内容通道，版本号是代码
通道。发版时：改 `package.json` 的 `version`，在 `CHANGELOG.md` 加对应的 `## [x.y.z]` 小节，
提交后打标签 `vX.Y.Z` 并推送；`release` 工作流会校验标签与包版本一致、跑检查、打包 tarball、
创建 GitHub Release，并且只有在配置了 `NPM_TOKEN` secret 时才发布到 npm。`engines.dsh` 跟随
运行的 Harness 版本，依赖更新的 DSH API 时再提高。

## 发布到 npm

npm 自 2025 年 11 月起只支持 **Granular Access Token**（Classic/Automation 令牌已移除），并且
用 Granular 令牌直接发布的能力将于 2027 年 1 月移除，长期应改用 **Trusted Publishing (OIDC)**。

- 方式一（令牌）：npmjs.com → Access Tokens → Generate New Token → 选择
  **Packages and scopes** 为 *Read and write (publish and stage)*（仅发布新版本），复制令牌后加到
  仓库 Secrets `NPM_TOKEN`。`release` 工作流会在有该 secret 时执行 `npm publish --provenance`。
- 方式二（可信发布，推荐）：包首次发布后，在 npmjs.com 的包设置 → Trusted Publishing 添加
  GitHub Actions（仓库 `xiaolong233/dsh-dotnet-agent-skills`，工作流 `release.yml`，Environment
  填 `Default`）；没有 `NPM_TOKEN` 时工作流自动用 OIDC 发布。GitHub 环境的名称与 npm 的
  Environment name 必须一致。需要 Node 24 自带的 npm 11.5.1+；fork 若不想发布，加 secret
  `NPM_SKIP_PUBLISH=true`。

## 限制

- 技能正文来自上游，未做任何改写。DeepSeek Harness 默认把每条目录描述截断到
  `catalogDescriptionMaxLength`（500），而上游大多数描述更长，因此末尾诸如 “Do NOT use for…”
  的排除说明可能被截掉。按项目开启分组，或使用 `mode: index`，可控制目录体积。
- 上游的 `*.agent.md` 自定义代理与 Roslyn LSP 声明无法移植到 DeepSeek Harness，本插件不安装。
- 会话进行中切换某个行会追加一条替换 catalog 的消息，建议跨会话切换。

## 许可证

插件：MIT。技能内容：MIT，版权归 .NET Foundation 及贡献者。详见 `NOTICE`。
