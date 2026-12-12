# 文档站开发与部署

本目录是 CanaryLearning 的独立 VitePress 文档站。它只发布 `docs/.vitepress/dist` 静态资源，不代表仓库中的学习应用已经实现。

## 本地开发

```bash
cd docs
npm ci
npm run docs:dev
```

构建验证：

```bash
npm run docs:build
```

## Cloudflare Workers 部署

文档站使用 [`docs/wrangler.toml`](https://github.com/BOOMDEE/CanaryLearning/blob/main/docs/wrangler.toml)，Worker 名称为 `canarylearning-docs`，目标域名为 `https://docs.canarylearning.boomdee.dpdns.org`。这是独立的静态资源 Worker，不会覆盖或读取 CanaryLearning 应用的任何 Wrangler、D1、R2、OAuth 或其他运行配置。

自定义域名在 Cloudflare 中绑定并管理；配置文件不声明 `route` 或 `routes`，避免部署时覆盖现有绑定。部署令牌仅授予 `canarylearning-docs` 的 Individual Workers Editor 权限。

`.github/workflows/deploy-docs.yml` 仅在 `docs/**` 变更或手动 dispatch 时运行，先执行 `npm ci` 与 `npm run docs:build`，再在仓库配置以下标准 secrets 时部署：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

若 secrets 缺失，工作流会完成构建并明确跳过部署，不会伪称已经上线。

Duolingo Userinfo Reader MCP 的既有文档服务域名 `docs.duoinfo.boomdee.dpdns.org` 与其 Worker 配置属于另一项目。本仓库不修改、迁移或复用该域名；CanaryLearning 使用自己的 Worker 名称和自定义域名。
