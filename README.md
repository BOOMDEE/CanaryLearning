# CanaryLearning

> **Learn lightly. Remember deeply.**
>
> 轻松地学习，深刻地记住。

CanaryLearning 是一个面向所有学习者的 AI 驱动学习平台项目，目标是让学习更轻松、更系统，并让每位用户真正掌握自己的学习数据。它不是把工具简单拼在一起，而是希望围绕学习、练习、复习、知识整理与个人学习伙伴，形成可扩展、可自主管理的学习系统。

> **项目状态：Early Development · Foundation**
>
> 当前仓库处于初始化阶段，仅包含项目文档、协作规范与目录骨架。下文介绍的产品能力和技术方案均为规划，不代表功能已实现或可供使用。

## 愿景

建立一个开放、轻量、优雅、有趣的 AI 学习空间：让 AI 帮助学习者更好地理解与练习，同时让知识、记录和数据始终由用户掌控。长期方向是完全开源、无广告、支持多模型，并为自托管和其他部署环境保留空间。

## 产品构想（均为 Proposed）

- **Learning Agent**：可创建个人 AI 学习伙伴，自定义名称、称呼、交流风格、模型和记忆。
- **Mistake Book**：整理错题、分析错误原因、发现知识漏洞并安排复练。
- **Recall Studio**：基于教材和资料生成背诵提纲、默写单、填空练习及批改结果。
- **Podcast Studio**：把教材、笔记与文档转化为便于收听的学习播客。
- **Knowledge Space**：管理知识、笔记、资料、思维导图与知识关系。
- **Learning Hub**：组织学习计划、复习安排和学习记录。
- **Agent Tools & Skills**：让学习伙伴通过受控工具创建、修改和管理学习资源，而不只生成聊天文本。

这些模块尚未实现，具体范围、交互与数据模型仍待设计。

## 产品原则

1. **学习优先**：围绕理解、练习、回忆和反馈组织体验，而不是堆叠 AI 功能。
2. **用户拥有数据**：规划可理解、可携带的数据导入与导出路径，避免不必要的平台锁定。
3. **AI 可替换**：通过清晰的 Provider 抽象支持多模型与自定义 API Endpoint，避免业务逻辑绑定单一供应商。
4. **轻量且可扩展**：先解决真实学习问题，再按需要增加服务和依赖。
5. **透明与可控**：清楚标明 AI 生成内容与系统行为，并为用户提供管理权。
6. **隐私友好、无广告**：长期目标是不以广告驱动产品，并审慎处理学习数据。
7. **灵动但克制的 UI（Proposed）**：整体界面以 Material 3 Expressive（M3E）为设计方向，强调学习焦点、可读性与可访问性；详见[架构中的 UI 设计方向](docs/architecture/overview.md)。

## 技术方向（规划中）

- 前端：React、TypeScript、Vite
- UI：Tailwind CSS、shadcn/ui
- API：Hono、Cloudflare Workers
- 数据与存储：Cloudflare D1、R2、KV
- 状态与异步任务：Durable Objects、Queues / Workflows（按实际需要评估）
- AI：可插拔的 Provider Adapter 与自定义 Endpoint
- 部署：Wrangler；架构尽量保持可迁移性

目前没有应用代码、依赖清单、数据库或部署配置。上述技术仍属 Proposed，需在后续技术决策中确认。

## 仓库结构

```text
CanaryLearning/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── workflows/                 # CI 尚未配置
│   └── PULL_REQUEST_TEMPLATE.md
├── apps/
│   ├── web/                        # 规划：Web 前端
│   └── api/                        # 规划：API 应用
├── docs/
│   ├── architecture/               # 架构方向与未决事项
│   ├── development/                # 开发与协作规范
│   └── product/                    # 产品愿景与范围构想
├── packages/
│   ├── ai/                         # 规划：AI Provider 抽象
│   ├── shared/                     # 规划：跨模块共享逻辑
│   ├── skills/                     # 规划：Agent Skills / Tools
│   └── ui/                         # 规划：共享 UI
├── scripts/                        # 规划：项目脚本
├── workers/                        # 规划：Cloudflare Workers 服务
├── .editorconfig
├── .gitattributes
├── .gitignore
├── CHANGELOG.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── LICENSE
├── README.md
└── SECURITY.md
```

带 `.gitkeep` 的目录是用于保留规划中的结构占位，不表示其中已有业务实现。

## 开发环境与启动

当前阶段没有安装或配置任何应用运行时、包管理器、依赖、测试框架或开发服务器，因此**目前没有可执行的安装、启动或构建命令**。阅读和编辑文档只需要 Git 与任意 Markdown 编辑器。

开始实现首个应用后，将在确定 workspace 与工具链时补充准确的 Node.js / 包管理器版本、安装步骤、脚本和测试命令；在此之前不会提供可能误导的启动说明。

### 环境变量

当前项目没有运行时环境变量，也没有 `.env.example`。`.gitignore` 会忽略本地 `.env` 文件和密钥文件；新增配置时应只提交不含秘密的示例，并通过安全的部署配置注入真实凭据。

## 部署方向

**Proposed：**优先评估 Cloudflare Workers 与 Wrangler，并根据实际模块需要引入 D1、R2、KV、Durable Objects 或异步任务服务。服务边界应保持清晰，避免将产品逻辑不可逆地绑定到单一云平台。当前没有已部署环境、线上地址或生产配置。

## 参与贡献

项目仍处于 Foundation 阶段。提交建议前请先阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md)、[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) 与 [`SECURITY.md`](SECURITY.md)。Issue 模板和 Pull Request 模板已建立；安全报告专用渠道尚待配置，请勿在公开讨论中披露敏感漏洞细节。

## 许可证

本项目采用 Apache License 2.0，版权声明为 `Copyright 2026 尹嘉骐`。详见 [`LICENSE`](LICENSE)。
