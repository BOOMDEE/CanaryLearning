# 参与贡献

感谢你关注 CanaryLearning。项目目前处于 Foundation / Early Development 阶段，产品模块与技术细节仍在讨论中。提交较大功能前，建议先通过 Issue 对齐问题、范围与方案，避免投入到尚未确认的方向。

## 如何参与

你可以参与产品讨论、架构评审、文档改进、问题报告或后续代码实现。请先查看 README 中的项目状态和 [`docs/architecture/overview.md`](docs/architecture/overview.md)，并遵守 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。

## 提交 Issue

- 使用仓库提供的 Bug Report 或 Feature Request 模板。
- 一个 Issue 聚焦一个问题，提供可复现步骤、预期结果、实际结果和相关环境信息。
- 新功能建议请先说明学习者遇到的问题及其价值，再讨论实现方案。
- 不要在 Issue、提交记录或讨论中粘贴密码、访问令牌、个人学习数据或尚未修复的漏洞细节。

## 提交 Pull Request

1. 从 `main` 创建主题分支；若仓库权限或团队流程另有要求，以维护者说明为准。
2. 让每个 PR 尽可能聚焦、规模适中，并关联对应 Issue（如有）。
3. 更新与改动相关的文档、测试和变更记录。
4. 提交前运行与改动相符的检查；目前仓库尚未配置应用代码、CI 或测试脚本，新增这些能力时请同时记录如何运行。
5. 填写 Pull Request 模板，说明动机、变更内容、验证方式及兼容性影响。
6. PR 合并策略由维护者结合仓库设置决定；请不要自行改写他人历史。

## 分支命名

建议采用小写 kebab-case，并带上类型前缀：

- `feat/<short-description>`：新功能
- `fix/<short-description>`：修复
- `docs/<short-description>`：文档
- `refactor/<short-description>`：重构
- `test/<short-description>`：测试
- `chore/<short-description>`：维护工作

## Commit Message

采用 Conventional Commits：

```text
<type>(<optional-scope>): <imperative summary>
```

常用类型：`feat`、`fix`、`docs`、`refactor`、`test`、`chore`、`build`、`ci`。主题简洁、使用英文，必要时在正文补充背景与影响。破坏性变更应在正文标注 `BREAKING CHANGE:`。

## 代码风格

- 新增 TypeScript 代码应启用严格类型检查，避免无必要的 `any` 与重复类型定义。
- 优先采用清晰、局部、可测试的模块边界；不要为尚不存在的需求提前引入抽象或依赖。
- 对外接口、复杂规则和非显然行为应添加简短说明；避免无信息量注释。
- 异步边界、外部输入与第三方响应都应进行校验；错误应保留可诊断的上下文，但不得泄露秘密或个人数据。
- 如实现中引入格式化、lint 或测试工具，请在同一变更中提供配置与运行说明。
- 文本文件使用 UTF-8 与 LF；基础编辑器约定见 `.editorconfig` 和 `.gitattributes`。

## 文档贡献

- 默认使用简体中文；面向跨语言开发者的技术说明可使用英文。
- 清楚区分已实现能力与 Proposed / TBD 方案，不把设想写成已交付功能。
- 示例必须可验证，不编造链接、部署地址、邮箱、依赖或运行命令。
- 涉及产品范围、数据格式或架构决策时，同步更新对应文档。

## 提交前检查

- [ ] 变更范围与对应 Issue / 讨论一致，未夹带无关改动。
- [ ] 没有提交 `.env`、密钥、个人数据、依赖目录或构建产物。
- [ ] 文档中的状态、链接、命令与仓库实际情况一致。
- [ ] 新增代码附有适当测试，并记录如何运行。
- [ ] `git diff --check` 无空白错误。
- [ ] Commit Message 符合约定。
