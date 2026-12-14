// The upstream groups this bundle exposes, one Loader row each.
//
// `scripts/generate.mjs` turns this table into the per-row entry modules,
// locale files, and icons; the runtime reads the same table for titles and
// index-mode descriptions. `count` is the upstream skill count at the pinned
// commit and is display-only.

/** @typedef {{ id: string, count: number, title: { en: string, zh: string }, description: { en: string, zh: string } }} GroupMeta */

/** @type {GroupMeta[]} */
export const GROUPS = [
  {
    id: 'dotnet',
    count: 5,
    title: { en: 'C# and .NET core', zh: 'C# 与 .NET 核心' },
    description: {
      en: 'Core C# and .NET guidance: language patterns, refactoring, breaking changes, MSBuild fundamentals, and local SDK setup.',
      zh: 'C# 与 .NET 核心指导：语言模式、重构、破坏性变更、MSBuild 基础与本地 SDK 配置。',
    },
  },
  {
    id: 'dotnet-advanced',
    count: 4,
    title: { en: 'Advanced .NET', zh: '高级 .NET' },
    description: {
      en: 'Niche C# and .NET scenarios: file-based scripts, P/Invoke, trusted NuGet publishing, and vectorization.',
      zh: '小众 C#/.NET 场景：文件级脚本、P/Invoke、NuGet 可信发布与向量化。',
    },
  },
  {
    id: 'dotnet-ai',
    count: 1,
    title: { en: 'AI and ML for .NET', zh: '.NET AI 与机器学习' },
    description: {
      en: 'Choose .NET AI and ML technology and integrate LLMs, agents, RAG, MCP, or ML.NET.',
      zh: '选择 .NET AI/ML 技术并集成 LLM、代理、RAG、MCP 或 ML.NET。',
    },
  },
  {
    id: 'dotnet-aspnetcore',
    count: 2,
    title: { en: 'ASP.NET Core', zh: 'ASP.NET Core' },
    description: {
      en: 'ASP.NET Core web APIs and converting Blazor Server apps to web apps.',
      zh: 'ASP.NET Core Web API，以及把 Blazor Server 应用迁移为 Web 应用。',
    },
  },
  {
    id: 'dotnet-blazor',
    count: 11,
    title: { en: 'Blazor', zh: 'Blazor' },
    description: {
      en: 'Blazor component authoring, interactivity, data flow, authentication, prerendering, and project setup.',
      zh: 'Blazor 组件编写、交互性、数据流、认证、预渲染与项目创建。',
    },
  },
  {
    id: 'dotnet-data',
    count: 2,
    title: { en: 'Data access and EF Core', zh: '数据访问与 EF Core' },
    description: {
      en: 'Entity Framework Core query optimization and data-driven ASP.NET Core applications.',
      zh: 'Entity Framework Core 查询优化与数据驱动的 ASP.NET Core 应用。',
    },
  },
  {
    id: 'dotnet-diag',
    count: 7,
    title: { en: 'Diagnostics and performance', zh: '诊断与性能' },
    description: {
      en: 'Performance investigations, trace collection, dumps, crash symbolication, and microbenchmarking.',
      zh: '性能调查、trace 采集、转储、崩溃符号化与微基准测试。',
    },
  },
  {
    id: 'dotnet-maui',
    count: 8,
    title: { en: '.NET MAUI', zh: '.NET MAUI' },
    description: {
      en: 'MAUI app lifecycle, navigation, data binding, dependency injection, layout, theming, and environment checks.',
      zh: 'MAUI 应用生命周期、导航、数据绑定、依赖注入、布局、主题与环境检查。',
    },
  },
  {
    id: 'dotnet-msbuild',
    count: 21,
    title: { en: 'MSBuild', zh: 'MSBuild' },
    description: {
      en: 'Build failure analysis, binlogs, build performance, parallelism, item and property patterns, and modernization.',
      zh: '构建失败分析、binlog、构建性能、并行、Item/Property 模式与现代化。',
    },
  },
  {
    id: 'dotnet-nuget',
    count: 1,
    title: { en: 'NuGet', zh: 'NuGet' },
    description: {
      en: 'NuGet package management and Central Package Management migration.',
      zh: 'NuGet 包管理与中央包管理（CPM）迁移。',
    },
  },
  {
    id: 'dotnet-template-engine',
    count: 6,
    title: { en: '.NET templates', zh: '.NET 模板' },
    description: {
      en: 'Template discovery, instantiation, authoring, validation, and smart defaults.',
      zh: '模板发现、实例化、编写、校验与智能默认值。',
    },
  },
  {
    id: 'dotnet-test',
    count: 6,
    title: { en: '.NET testing', zh: '.NET 测试' },
    description: {
      en: 'Run, filter, and analyze tests; coverage, testability, evidence, and test review.',
      zh: '运行、筛选与分析测试；覆盖率、可测试性、证据与测试评审。',
    },
  },
  {
    id: 'dotnet-test-migration',
    count: 6,
    title: { en: 'Test migrations', zh: '测试框架迁移' },
    description: {
      en: 'Migrate MSTest, xUnit, NUnit, and VSTest to current frameworks and Microsoft.Testing.Platform.',
      zh: '把 MSTest、xUnit、NUnit 与 VSTest 迁移到当前框架与 Microsoft.Testing.Platform。',
    },
  },
  {
    id: 'dotnet-upgrade',
    count: 6,
    title: { en: '.NET upgrades', zh: '.NET 升级' },
    description: {
      en: 'Migrate across .NET versions, nullable references, AOT compatibility, and thread-abort removal.',
      zh: '跨 .NET 版本迁移、可空引用、AOT 兼容性与 Thread.Abort 移除。',
    },
  },
  {
    id: 'dotnet-winforms',
    count: 1,
    title: { en: 'Windows Forms', zh: 'Windows Forms' },
    description: {
      en: 'WinForms project setup, UI design, data binding, and accessibility.',
      zh: 'WinForms 项目创建、UI 设计、数据绑定与无障碍。',
    },
  },
  {
    id: 'dotnet11',
    count: 2,
    title: { en: '.NET 11', zh: '.NET 11' },
    description: {
      en: 'New .NET 11 APIs and language features.',
      zh: '.NET 11 的新 API 与语言特性。',
    },
  },
]

/** Row config keys accepted by every group plugin. */
export const GROUP_IDS = GROUPS.map((group) => group.id)
