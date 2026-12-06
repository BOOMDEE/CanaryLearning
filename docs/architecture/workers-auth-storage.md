# Workers 登录、数据隔离与存储

> **实现状态：本地实现与配置模板已准备；尚未连接真实 Cloudflare 资源或 GitHub OAuth。**本说明描述当前仓库代码，不代表真实 OAuth、D1/R2 读写、线上迁移或部署已验证。

## 运行结构

- `apps/web` 继续使用 React、TypeScript 与 Vite；身份页和学习界面作为 Cloudflare Workers Static Assets 提供。
- `workers/src/index.ts` 提供同源 HTTP API。根目录 `wrangler.jsonc` 将 `/api/*` 交给 Worker，其余路由通过 Workers Static Assets 使用 SPA fallback。OAuth callback 与写请求使用固定 `APP_ORIGIN`，不能从请求 Host 推导。
- D1 保存 GitHub 账号标识、哈希后的会话 token、短期 OAuth state 摘要和每个账号当前 R2 快照的版本/对象键/字节数/更新时间。
- 私有 R2 bucket 保存每账号的 JSON schema v2 学习快照。对象键以内部随机用户 ID 隔离，并按不可变 revision 存放；客户端不能直接访问 R2。
- 当前五类模块依旧使用现有 localStorage 作为浏览器镜像。登录后首次空云端会把本机快照初始化到 R2；本机为空时恢复当前账号云端快照。之后本地保存自动提交新版本。
- 服务端用 `If-Match` 版本号做乐观并发控制。遇到跨设备 revision 冲突时停止自动写入，页面提供“保留本机”或“以云端替换本机”选项，并可先下载本机备份；不会静默选择一侧。

## GitHub OAuth 与会话

OAuth Web flow 只请求 `read:user`，使用随机 state 与 PKCE S256；state 通过带有效期条件的单条 `DELETE ... RETURNING` 原子消费，避免并发重放。回调固定到 `APP_ORIGIN`，服务端调用 GitHub `/user` 取得公开账号资料，随后不保存 GitHub access token；会话使用随机 256-bit token，只将 SHA-256 摘要存入 D1。浏览器 Cookie 为 `HttpOnly; Secure; SameSite=Lax; Path=/`，30 天有效；退出登录会从 D1 撤销该会话。以上仍未用真实 OAuth 凭据验证。

部署的 GitHub OAuth App 需要把 Authorization callback URL 配置成 `APP_ORIGIN` 下的 `/api/auth/github/callback`。多个域名应先确认 GitHub OAuth App 的 callback URL 行为，不要假设每个预览域名都已允许。`wrangler.jsonc` 中的 `https://canarylearning.example.com` 是明确占位域名。

## 管理员边界

只有 `ADMIN_GITHUB_IDS` 明确列出的 GitHub 数字 ID 才具有管理员权限；默认空值意味着没有管理员。管理员 API 只返回账号公开资料（GitHub ID、login、显示名、头像、创建时间）以及全局账号总数、具有快照的账号数和当前快照字节总量。管理员 API 不返回学习记录，也没有读取任何个人学习内容的查询接口。R2 对象键、用户数据与快照正文不会出现在管理员接口中。

如需配置管理员，先让指定账号登录一次，再从 GitHub 用户资料确认其数字 ID，并把该 ID 加入 `wrangler.jsonc` 的 `ADMIN_GITHUB_IDS`；多个 ID 用逗号分隔。不要把 GitHub access token 当作管理员 ID。

## 还需维护者配置的项目

1. 在用户确认后创建 CanaryLearning 专属 D1 数据库 `canarylearning`，将 Cloudflare 返回的真实数据库 ID 写入 `wrangler.jsonc`；创建私有 R2 bucket `canarylearning-user-data`。不得复用其他项目资源。仓库配置中的 D1 ID 是明确的待替换标记，不是有效资源 ID。
2. 创建 GitHub OAuth App，保存 Client ID 与 Client Secret，然后通过 `wrangler secret put GITHUB_CLIENT_ID` 和 `wrangler secret put GITHUB_CLIENT_SECRET` 写入 Worker secrets。
3. 为真实 OAuth 回调域名设置 GitHub App Authorization callback URL。Client ID/Secret 没有写入仓库。
4. 在 GitHub Actions secrets 配置 `CLOUDFLARE_ACCOUNT_ID` 与最小权限 `CLOUDFLARE_API_TOKEN`（需要部署 Worker 并应用 D1 migrations 的权限）。`deploy-workers.yml` 仅在 `main` 推送或手动触发后运行测试和构建，再应用远端 D1 migration 并部署 Worker；真实 ID、域名占位未替换时会提前失败。
5. 将已确认的管理员 GitHub 数字 ID 加入 `ADMIN_GITHUB_IDS`；未设置时管理员区域不可访问。

创建资源、写远端 migration、上传 Worker secrets 和线上部署均属于外部 Cloudflare 变更；本地代码阶段不会执行这些动作。

## 本地命令

在 `apps/web` 下运行 `npm test`、`npm run build` 和 `npm run worker:dry-run`。要通过 Wrangler 使用本地 D1/R2 模拟，先运行 `npm run db:migrate:local`，再运行 `npm run worker:dev`。这些命令使用 Wrangler 本地状态，不连接线上 D1/R2；未配置 OAuth secrets 时登录端点会明确返回不可用。`npm run db:migrate:remote` 与 `npm run worker:deploy` 会改变线上资源，本地阶段不执行。
