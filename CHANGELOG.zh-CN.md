# 更新日志

[English](CHANGELOG.md)

本文件记录插件的所有重要变更。格式参照
[Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循
[语义化版本](https://semver.org/lang/zh-CN/)。

## [0.2.2] - 2026-12-14

### 修复

- release job 现在运行在 GitHub 环境 `Default` 中，与 npm trusted publisher 的 Environment
  name 一致；没有 `NPM_TOKEN` 时通过 OIDC 发布。上一轮跳过 npm 发布，是因为开关放在了 job
  看不到的环境级变量里。

### 变更

- npm 发布不再依赖仓库变量；fork 想跳过发布可添加 secret `NPM_SKIP_PUBLISH=true`。

## [0.2.1] - 2026-12-14

### 修复

- 发布工作流幂等：已存在的 GitHub Release 改为替换 tarball 而不是让流程失败；已发布到 npm 的版本会被跳过。
- npm 发布文档更新为当前令牌模型（granular 令牌、staged 发布、trusted publishing）。

## [0.2.0] - 2026-12-14

### 新增

- 无需发版的技能滚动更新：`source.manifestUrl`、`source.manifestPath` 与默认的
  `$DSH_HOME/dotnet-skills.manifest.json`；后台定时检查，失败后 15 分钟重试；诊断信息写入
  `$DSH_HOME/cache/dsh-dotnet-agent-skills/state.json`。
- `skills-manifest.json` 与定时工作流 `refresh-manifest`：从 `dotnet/skills` 的 main 重新生成，
  仅在上游 commit 或摘要变化时提交。
- `/dotnet-skills update` 命令与面板上的「检查上游更新」按钮。
- Microsoft Learn MCP 服务器行（streamable HTTP，默认开启）与 binlog MCP 行（默认关闭）。
- 本包页面上的「Skill groups」面板：pin、缓存目录、来源、已启用分组、重试与检查更新按钮。
- 索引（router）模式：每组只注册一个技能，其正文列出组内成员技能的文件路径。
- 中文 README、中文插件详情页、`CHANGELOG.zh-CN.md`、发布工作流。

### 修复

- 下载暂存目录在写文件前创建父目录，修复首次下载 `ENOENT`。
- 客户端半边改挂到裸包名根行；原先的子路径行永远无法加载面板。
- 通过 `ctx.get` 读取 `ctx.commands`，修复 UI 行因未声明注入而无法激活。

## [0.1.0] - 2026-12-14

### 新增

- 来自 `dotnet/skills` 的 16 个可独立开关的技能分组（89 个技能），默认只开启 `dotnet`。
- 从 GitHub 按钉住的 commit 下载并校验字节数与 SHA-256，按 profile 缓存。
- `/dotnet-skills` 状态命令、每组 `excludeSkills`、描述长度上限、`skillsDir`、镜像与离线支持。
- MIT 许可、NOTICE、英文文档、CI 工作流与单元测试。
