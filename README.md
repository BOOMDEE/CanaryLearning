# CanaryLearning

> **Learn lightly. Remember deeply.**
>
> 轻松地学习，深刻地记住。

CanaryLearning 是一个面向所有学习者的 AI 驱动学习平台项目，目标是让学习更轻松、更系统，并让每位用户真正掌握自己的学习数据。它不是把工具简单拼在一起，而是希望围绕学习、练习、复习、知识整理与个人学习伙伴，形成可扩展、可自主管理的学习系统。

> **项目状态：Early Development · 基础 Worker 已部署；Recall Studio 的 Workers AI 接入代码已准备，尚未部署**
>
> 仓库包含五个 Web 学习切片、Recall Studio 的来源文本 AI 出题草稿、VoidID OIDC（部署者配置）与 GitHub OAuth 回退/会话 API、按身份提供方独立键隔离的浏览器存储、D1 账号/会话/版本元数据、私有 R2 快照以及只看账号资料和汇总统计的管理员区域代码。前端仍以本机 `localStorage` 为工作副本，云同步使用 schema v2 快照。AI 原文仅在用户主动生成时发送给 Workers AI，不写入 CanaryLearning 学习数据；AI 配额表只记录账号标识、UTC 时间窗和每日计数，生成结果先由用户审阅，再选择保存。专用 D1/R2 已创建，三条既有远端 migration 已应用，基础 Worker 与静态站点已部署到 `https://learn.boomdee.dpdns.org`。AI 配额 migration `0004` 和 Workers AI 接入尚未部署，本次未执行真实推理。管理员 GitHub ID 已配置，资料记录已预置；VoidID 与 GitHub OAuth 的真实 client/回调尚未配置，因此真实登录与云端读写还未验证；GitHub Actions secrets 仍待配置。

## 愿景

建立一个开放、轻量、优雅、有趣的 AI 学习空间：让 AI 帮助学习者更好地理解与练习，同时让知识、记录和数据始终由用户掌控。长期方向是完全开源、无广告、支持多模型，并为自托管和其他部署环境保留空间。

## 产品构想

- **Learning Hub**：首个前端切片提供本地学习任务清单；计划、复习安排、记录和跨设备能力仍未实现。
- **Learning Agent**：可创建个人 AI 学习伙伴，自定义名称、称呼、交流风格、模型和记忆。
- **Mistake Book**：当前提供手动记录、编辑、删除错题及待复习/已复习状态；AI 诊断、知识漏洞分析和自动复习安排尚未实现。
- **Recall Studio**：支持手动问答卡与主动回忆自评；另有 Workers AI 来源文本出题代码，可生成带原文依据的草稿供用户核对后保存。代码尚未部署或执行真实推理；AI 不自动判分。
- **Podcast Studio**：当前支持手动新建/编辑/删除脚本项目，以及添加、编辑、删除、排序文本段落；可预览并复制完整脚本。教材/笔记转换与音频生成、播放、录音和转写尚未实现。
- **Knowledge Space**：当前支持本地纯文本笔记的新增、编辑、删除、标签及搜索/筛选；资料附件、思维导图、知识关系、自动关联和 AI 总结/生成尚未实现。
- **Agent Tools & Skills**：让学习伙伴通过受控工具创建、修改和管理学习资源，而不只生成聊天文本。

除上述五个本地切片外，其他能力仍是规划。首个学习闭环的候选范围记录在 [`MVP 学习流程提案`](docs/product/mvp-learning-flow.md)，目前仍待验证；Recall Studio 已有手动问答卡和自评，并新增未部署、未执行真实推理的 AI 出题原型，但尚不包含提案中的完整练习闭环。

## 产品原则

1. **学习优先**：围绕理解、练习、回忆和反馈组织体验，而不是堆叠 AI 功能。
2. **用户拥有数据**：当前切片支持本地 JSON 备份与恢复；更完整的数据携带能力仍需规划，避免不必要的平台锁定。
3. **AI 可替换**：通过清晰的 Provider 抽象支持多模型与自定义 API Endpoint，避免业务逻辑绑定单一供应商。
4. **轻量且可扩展**：先解决真实学习问题，再按需要增加服务和依赖。
5. **透明与可控**：清楚标明 AI 生成内容与系统行为，并为用户提供管理权。
6. **隐私友好、无广告**：长期目标是不以广告驱动产品，并审慎处理学习数据。
7. **灵动但克制的 UI（Proposed）**：整体界面以 Material 3 Expressive（M3E）为设计方向，强调学习焦点、可读性与可访问性；当前 Web 切片以项目级 CSS tokens 局部映射该方向，不代表采用官方组件库或已完成平台级 M3E 验收。

## 技术方向与当前实现

- **当前 Web/Worker 代码**：React、TypeScript、Vite 与 Cloudflare Workers Static Assets；Worker API 负责 VoidID OIDC、GitHub OAuth 回退、会话、D1 元数据、R2 云快照和管理员汇总。登录后的本机数据按 GitHub 数字 ID 分区，R2 保存当前账号的 schema v2 JSON 快照。
- **UI**：使用项目级 CSS 与 M3E 设计方向，不依赖 Tailwind、shadcn/ui 或额外图标库。
- **尚未完成**：GitHub OAuth Client ID/Secret 尚未设置，真实登录、会话和跨设备云端读写仍未验证；GitHub Actions secrets 尚未配置。Workers AI binding 与配额 migration `0004` 仅在代码中，尚未部署或应用；没有执行真实推理。KV、Durable Objects、队列与多 Provider Adapter 仍属 Proposed。

## 仓库结构

```text
CanaryLearning/
├── apps/
│   ├── web/                       # Learning Hub、Recall Studio、Mistake Book、Knowledge Space、Podcast Studio 本地切片
│   └── api/                       # 规划中的 API（尚未实现）
├── docs/
│   ├── architecture/              # 架构方向与未决事项
│   ├── design/                    # Proposed M3E 设计基础
│   ├── development/               # 开发规范与护栏
│   └── product/                   # 产品愿景与候选流程
├── packages/                      # 规划中的共享包
├── scripts/                       # 规划中的项目脚本
└── workers/                       # Cloudflare Workers API 与 D1 migrations
```

`workers/` 已有 Worker API、D1 migration 与本地配置模板；`packages/`、`apps/api/` 等其他目录仍可能只是结构占位。

## 开发环境与启动

需要 Node.js 22.12 或更高版本。在 `apps/web` 目录执行：

```sh
npm install
npm run dev
```

执行检查：

```sh
npm test
npm run build
npm run preview
```

`npm test` 使用 Node.js 内置测试运行器。`npm run preview` 在生产构建完成后本地预览 `dist`。五类学习数据在浏览器按账号命名空间保存；旧匿名数据默认不会显示给新账号，首次登录时可明确选择复制认领（保留原件）或保持分开。JSON 备份仍使用 schema v1/v2；云端快照使用 schema v2，最大 5 MiB。浏览器 `localStorage` 多键写入非原子，失败时尽力回滚，浏览器或进程中断仍可能留下部分写入。清除站点数据会移除本地记录。

本地 Workers 预览（不会使用真实 Cloudflare 资源）需在 `apps/web` 目录运行：

```sh
npm ci
npm run build
npm run db:migrate:local
npm run worker:dev
```

`wrangler.jsonc` 已填写专用 D1 ID、R2 bucket 名、管理员数字 ID 与 `APP_ORIGIN=https://learn.boomdee.dpdns.org`；本地预览仍使用本地模拟资源，且缺少 OAuth secrets 时登录端点会显示不可用。自定义域名路由已随 Worker 部署生效。

若某个模块显示本地读取警告，该模块会阻止普通编辑写入，以免过滤后的记录覆盖无法识别的数据；当前没有内置修复工具。

## CI 验证

`.github/workflows/ci.yml` 会在 `push` 和 `pull_request` 时运行 Web/Worker 校验测试、Web 类型检查与构建，以及本地 Wrangler Worker bundle dry-run；不连接线上资源、不部署。`.github/workflows/deploy-workers.yml` 只允许 `main` 推送或从 `main` 手动触发，并要求 `production` environment；Cloudflare secrets 仅注入远端迁移和部署步骤。此工作流尚未运行，GitHub Environment 是否配置审批人仍需检查。

## 环境变量

`wrangler.jsonc` 包含非秘密的 D1 数据库 ID、R2 bucket 名、正式来源域名和管理员数字 ID。管理员显示名以 Worker secret 保存；OAuth Client ID/Secret 也须以 Worker secret 配置。GitHub Actions 需要 `CLOUDFLARE_ACCOUNT_ID` 与最小权限 `CLOUDFLARE_API_TOKEN` secrets。任何真实 secret 都不应进入 Git。

## 部署方向

运行目标为 Cloudflare Workers；专用 D1 `canarylearning` 与私有 R2 `canarylearning-user-data` 已绑定，三条既有远端 migration 已应用，基础 Worker 已由 Wrangler 直接部署到 `https://learn.boomdee.dpdns.org`。Recall Studio Workers AI 接入与配额 migration `0004` 尚未部署或应用；本次改动未调用模型，也未变更线上资源。管理员账号资料已预置，但尚无登录会话。待完成事项是配置 GitHub OAuth Client ID/Secret 并真实验证登录与云同步；GitHub Actions secrets 尚未配置，因此自动部署工作流仍需在满足 `main` 限制后另行设置。此前的基础版本部署没有推送或修改 `main`。

## 参与贡献

项目仍处于早期开发阶段。提交建议前请先阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md)、[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) 与 [`SECURITY.md`](SECURITY.md)。Issue 模板和 Pull Request 模板已建立；安全报告专用渠道尚待配置，请勿在公开讨论中披露敏感漏洞细节。

## 许可证

本项目采用 Apache License 2.0，版权声明为 `Copyright 2026 尹嘉骐`。详见 [`LICENSE`](LICENSE)。
