# .NET 智能体技能

.NET 团队发布了 89 个编码智能体技能，覆盖 C#、.NET、MSBuild、Blazor、MAUI、诊断、测试与升级。
本包把它们接入 Harness，拆成 16 个可独立开关的分组，会话只加载你打开的那些组。

## 你会得到

- **一组一行。** 每一行注册自己的技能提供者；在 Plugins 中禁用某行，它的技能就离开会话目录。
- **渐进加载。** 目录只显示名称和简短描述；模型用 `skill` 工具加载某个技能时，完整说明才进入
  上下文。
- **一次校验过的下载。** 最先启用的行从 `dotnet/skills` 下载钉住的 commit，校验字节数与 SHA-256
  摘要后发布到 `$DSH_HOME/cache/dsh-dotnet-agent-skills/<profile>/skills-<digest>`，所有行共用。
- **`/dotnet-skills`。** 显示 pin、缓存路径、下载状态与已启用分组；`/dotnet-skills refresh` 重试
  失败的下载，`/dotnet-skills update` 检查清单。
- **本页下方的面板。** 报告钉住的 commit、缓存目录、下载状态、每个已启用分组及其技能数，并提供
  重试与检查更新按钮；分组开关就在面板下方。
- **可选滚动更新。** 配置 `source.manifestUrl` 后，插件检查本仓库的 `skills-manifest.json`；发现
  更新的上游 commit 时下载、按已发布摘要校验，并以一次 catalog 刷新完成切换。清单由定时工作流
  重新生成，因此技能可以前进而无需重装或重新发布插件。

## 如何选择分组

安装后只开启 `dotnet`：5 个核心技能，约 700 个目录 token。全部开启约为每次会话 11,000 个目录
token，因此按项目需要打开——性能排查用 `dotnet-diag`，构建问题用 `dotnet-msbuild`，UI 用
`dotnet-blazor`——并尽量跨会话切换，而不是在会话中间切换。

## 可选的 MCP 服务器

本包声明了一条默认关闭的 MCP 行，对应上游的 binlog 工具。仅在 `PATH` 中有 .NET SDK 10 或更高
版本时启用；首次使用时它会运行 `dotnet dnx Microsoft.AITools.BinlogMcp`。
另外还声明了一条默认开启的 Microsoft Learn MCP 服务器
（`https://learn.microsoft.com/api/mcp`），不需要账号或密钥；同一 profile 内只应保留一个
Microsoft Learn 服务器。

## 限制

- 上游的 `*.agent.md` 自定义代理与其 Roslyn 语言服务器声明无法移植，不属于本插件。
- 技能正文未改动。Harness 默认把目录描述截断到 500 字符，上游较长的描述可能丢失末尾的排除提示。
- 未配置清单通道时，钉住的技能只会随插件版本变化；配置 `source.manifestUrl` 或使用默认清单文件
  后，技能会按上文所述跟随上游更新。

本页描述的功能均由插件实现。上游技能内容版权归 .NET Foundation 及贡献者，采用 MIT 许可。

插件本身同样采用 MIT 许可；详见 `LICENSE` 与 `NOTICE`。
