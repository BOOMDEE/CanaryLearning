# 初始架构方向

> 状态：Foundation。本文用于记录方向与待验证的假设，不是已实施架构。除明确标注外，下述方案均为 **Proposed**；尚未决策的事项标为 **TBD**。

## 目标与边界

CanaryLearning 希望成为面向学习者的开放式 AI 学习系统。架构应支持多种学习体验和 AI 提供方，同时尽量保持模块可替换、数据可迁移。当前仓库包含文档与 React/TypeScript/Vite 客户端切片：Learning Hub 任务、Recall Studio 手动问答卡、Mistake Book 手动错题、Knowledge Space 纯文本笔记，以及仅供用户手动编写脚本的 Podcast Studio，均仅保存在浏览器本地；没有服务、数据库、Worker、AI Agent、账号或云同步。

## Cloudflare-first，但保持可迁移

**Proposed：**优先评估 Cloudflare 服务作为首选部署路径：Workers 承载边缘 API，D1 用于关系型数据，R2 保存用户文件，KV 用于适合的缓存或低延迟键值场景，Durable Objects 用于确有协调或持久状态需求的场景，Queues / Workflows 用于可靠异步任务。Wrangler 作为候选开发与部署工具。

Cloudflare 服务尚未配置。具体产品、绑定、区域、备份策略、成本边界和本地模拟方案均为 **TBD**。模块应通过清晰接口隔离平台特性，并评估未来迁移至其他运行环境的可行性；不能仅为使用某项服务而引入它。

## 前后端职责

- **Web 前端 — 部分实现：**`apps/web` 使用 React + TypeScript + Vite，含本地学习任务、手动问答卡/主动回忆、手动错题记录、纯文本笔记及手动播客脚本编辑切片；Podcast Studio 可管理项目和段落、排序、预览与复制，但不转换教材/笔记，也不生成或播放音频。前端负责界面呈现、用户交互、客户端状态与可访问性。Tailwind CSS 与 shadcn/ui 未安装或选定。
- **API — Proposed：**Hono + Cloudflare Workers；负责认证边界、输入校验、授权、领域用例编排与稳定的 HTTP 接口。API 不应把前端内部实现或特定 AI 供应商协议暴露为领域模型。
- **领域逻辑 — Proposed：**错题、复习、知识、学习计划与 Agent 的规则应放在可测试的模块中，并通过端口/适配器连接存储与外部服务。
- **数据存储 — Proposed：**D1、R2 等候选服务需按数据类型选择，并明确访问控制、保留、删除、导入导出与备份策略。

## UI 设计方向（Proposed）

**用户指定的方向：**CanaryLearning 的整体 UI 应以灵动、友好且易于使用的 Material 3 Expressive（M3E）为主要视觉与交互参考。M3E 在本文中是设计方向，不代表已确定具体 Web 组件库或 Android 实现；首份 Web tokens 与组件原则提案见 [`docs/design/m3e-foundation.md`](../design/m3e-foundation.md)，代码映射、品牌色与组件库仍为 **TBD**，当前也未引入 UI 依赖。

实现时优先用颜色、形状、字体层级、内容分组、尺寸与克制动效引导学习注意力；让界面有个性，但不牺牲文字易读、足够对比、键盘可达、减少动态效果偏好和窄屏响应式。表达性应服务于学习情境，重点打磨少数关键时刻，避免所有页面都堆满强调效果。

**参考资料及用途：**

- [Material Design 3](https://m3.material.io/) 与 [Material 3 Expressive 介绍](https://m3.material.io/blog/building-with-m3-expressive)：主要视觉/交互参考，用于研究色彩、形状、排版、层级、容器、动效和自适应组件等原则。
- [Anthropic Claude Cookbooks](https://github.com/anthropics/claude-cookbooks)：AI 编码、提示、工具调用与多模态能力的示例参考；它是代码与实践食谱，不是 UI 视觉规范，示例不应未经审查直接复制为产品实现。
- [Tundra Anti-AI UI Guide](https://tundraailabs.com/ui-guide)：作为非强制的 UI 反模式审查清单，帮助识别模板化布局、无理由的渐变或装饰、重复卡片和虚构社会证明等常见生成式界面痕迹。清单不是绝对禁令；设计应由真实产品内容与可用性决定，并避免反向滑入另一套套路。

语义 token、首个流程的组件候选与视觉验收清单已在设计基础提案中提出；`apps/web` 将部分 token 映射为页面级 CSS，并不代表已采用官方组件库或完成完整 M3E 验收。精确品牌色、字体资源、动效参数、跨页面实现与评审流程仍为 **TBD**。

前端与 API 的仓库边界、认证方式、API 版本化机制及部署拓扑均为 **TBD**。

## AI Provider Adapter

**Proposed：**定义平台内部稳定、尽量供应商中立的 AI 请求与响应接口，再由 Provider Adapter 负责把模型能力、认证、流式响应、结构化输出、工具调用、错误与速率限制映射到各供应商。自定义 API Endpoint 可作为后续兼容方向。

模型能力差异不可假装不存在：应提供能力声明与适配失败的清楚错误，避免悄悄改变用户请求。Provider 列表、接口协议、重试策略、数据发送告知、日志保留与密钥存储方式均为 **TBD**；目前没有任何 AI 集成或密钥配置。

## Learning Agent

**Proposed：**Learning Agent 是用户可配置的学习伙伴概念，可包含名称、称呼、沟通风格、选用模型、记忆范围与可调用能力。Agent 应由可组合的提示/策略、上下文装配和显式工具权限构成，而不是任意执行代码的黑盒。

记忆如何编辑、查看、导出、删除和隔离，Agent 的权限模型、对话存储、未成年人保护与人工确认边界均需专项设计，当前为 **TBD**。此处不代表已有 Agent 实现。

## Skills 与 Tools

**Proposed：**把 Skills（能力说明/工作流）与 Tools（可验证的操作接口）模块化。每个 Tool 应声明输入输出、权限和副作用；对数据写入、删除或外部通信等操作提供明确授权和审计。工具执行应由服务端校验，不应仅依赖模型遵守提示词。

清单格式、运行沙箱、版本兼容、权限提示与第三方扩展机制均为 **TBD**。当前没有工具注册表或 Skills 执行器。

## 用户数据自主

**当前已实现的有限能力：**新导出使用 schema v2，顶层为 `format: "canarylearning.local-data-backup"`、`schemaVersion: 2`、ISO `exportedAt` 与 `data`。`data` 恰好包含 `learningHub.tasks`、`recallStudio.cards`、`mistakeBook.entries`、`knowledgeSpace.notes` 和 `podcastStudio.projects` 五个模块。每个 Podcast 项目保存 `id`、`title`、`createdAt`、`updatedAt` 与按顺序排列的 `segments`；段落只含 `id`、`title`、`body`。导出只读取五个明确的 CanaryLearning 存储键，包括 `canarylearning.podcast-studio.projects.v1`，不扫描其他浏览器数据，也不上传。

**当前已实现的有限能力：**导入严格兼容旧 schema v1（精确的四模块结构，不含 `podcastStudio`）与 schema v2（五模块结构）；版本相关字段、模块键、记录字段和 ID 均须通过完整校验，文件上限为 5 MiB。预览会显示备份版本、五类数量与当前本地数量；v1 的 Podcast 备份数量明确显示为“未包含”，而非零。导入开始前会校验五个白名单键中的当前数据、保存完整快照，并在提交前再次比较快照。合并时同 ID 的本地记录优先；Podcast 项目冲突保留本地项目标题/元数据，同项目中同 ID 段落保留本地段落，非冲突项目或段落才追加。

schema v1 没有 Podcast 数据，所以 v1 合并与替换都原样保留现有 Podcast 存储值（包括键不存在时的 `null`）；v1 替换只替换文件中包含的四类数据，不会清除或重写现有脚本。schema v2 替换则只有在第二次明确确认后才会替换五个模块及全部脚本/段落。所有键均在校验通过后纳入统一写入与逆序尽力回滚流程；但浏览器 `localStorage` 不提供多键原子事务，页面/进程/浏览器中断仍可能留下部分写入，回滚也无法保证成功。文件全程在本机读取，不上传。

**Proposed：**用户应能理解平台保存了哪些学习数据，并在适用时查看、导出、删除或迁移。内容、元数据、附件、Agent 记忆和 AI 生成内容之间的边界需要清楚定义。当前 Web 切片已支持各模块逐条删除；全局/批量数据删除管理、完整删除语义、跨版本迁移与完整数据迁移尚未实现。

schema v1 到 v2 的向后兼容与 Podcast 保留语义已在当前本地导入/导出中实现；未来 schema 迁移、全产品数据模型、删除语义、备份加密、数据驻留与合规要求仍为 **TBD**。当前 JSON 下载与导入只覆盖这五个本地切片，不代表完整产品数据可携带能力。

## 待决策事项

- 首个学习流程已有 Recall Studio 主动回忆候选提案（见 [`docs/product/mvp-learning-flow.md`](../product/mvp-learning-flow.md)）；目标用户与流程仍待验证和维护者确认。
- Monorepo/workspace 工具与包管理器。
- 身份认证、授权与数据隔离模型。
- API 版本化与错误响应约定。
- 数据模式、迁移、导入导出格式与备份策略。
- AI Provider 接口、模型能力描述和用户数据处理策略。
- 测试、CI、部署与其他运行环境支持。
