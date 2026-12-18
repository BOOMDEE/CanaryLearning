# Workers 登录、数据隔离与存储

> **实现状态：Worker 与静态站点已部署，远端 D1 migration 已应用，专用 R2 已绑定；管理员 ID 与资料已预置。GitHub OAuth Client ID/Secret 尚未配置，因此真实登录、会话与云端读写仍未验证。**本说明描述当前仓库代码和已实测的线上状态。

## 运行结构

- `apps/web` 继续使用 React、TypeScript 与 Vite；身份页和学习界面作为 Cloudflare Workers Static Assets 提供。
- `workers/src/index.ts` 提供同源 HTTP API。根目录 `wrangler.jsonc` 将 `/api/*` 交给 Worker，其余路由通过 Workers Static Assets 使用 SPA fallback。OAuth callback 与写请求使用固定 `APP_ORIGIN`，不能从请求 Host 推导。
- D1 保存 GitHub 账号标识、哈希后的会话 token、短期 OAuth state 摘要和每个账号当前 R2 快照的版本/对象键/字节数/更新时间。
- 私有 R2 bucket 保存每账号的 JSON schema v2 学习快照。对象键以内部随机用户 ID 隔离，并按不可变 revision 存放；客户端不能直接访问 R2。
- 当前五类模块依旧使用现有 localStorage 作为浏览器镜像。登录后首次空云端会把本机快照初始化到 R2；本机为空时恢复当前账号云端快照。之后本地保存自动提交新版本。
- 服务端用 `If-Match` 版本号做乐观并发控制。遇到跨设备 revision 冲突时停止自动写入，页面提供“保留本机”或“以云端替换本机”选项，并可先下载本机备份；不会静默选择一侧。

## VoidID OIDC 与 GitHub 回退

VoidID 是登录页的主要入口，使用部署者配置的 `VOIDID_ISSUER`、`VOIDID_CLIENT_ID` 和 `VOIDID_CLIENT_SECRET` Worker secrets。Worker 从 `${VOIDID_ISSUER}/.well-known/openid-configuration` 发现 authorization、token 和 userinfo endpoint；不会在仓库中猜测 client ID，也不会写死 redirect URI。回调 URI 由 `APP_ORIGIN` 派生为 `/api/auth/voidid/callback`，因此部署者必须在 VoidID 客户端登记准确的正式域名回调地址。

VoidID 登录使用 `openid profile email` scope、state、nonce、PKCE S256、授权码交换和 userinfo；回调还必须验证 ID token 的 RS256 签名（通过 discovery 的 JWKS）、精确 issuer、audience、nonce 和未过期 `exp`，并要求 ID token 与 userinfo 的 `sub` 一致；只有在发现服务不可达或发现失败时，登录页才显示并依赖 GitHub 备用入口。无效 state、授权码交换失败或 userinfo 无效不会静默降级为另一个账号。VoidID 账户按 `issuer + sub` 建立独立映射（数据库内部以 issuer 摘要和 sub 组成稳定账户键），不会仅按邮箱自动合并 GitHub 账户。若未来需要关联两个已有账户，必须先增加明确的用户确认/迁移流程；当前不提供自动关联。

当前实现尚未用真实 VoidID client、回调和 token 完成端到端验证；本地测试覆盖发现元数据、JWT 验签/issuer/audience/exp/nonce、subject 一致性、PKCE/state、重复消费和会话保留，但不替代生产端到端验证；部署者配置 secrets、登记回调并验证发现/授权码交换/userinfo/会话/云同步前，不应把它描述为已完成的生产登录。

## VoidID 显式绑定
未绑定的 VoidID `(issuer, sub)` 不会创建 `users` 记录、不会按邮箱查找或合并账号，也不会创建独立学习空间。OIDC callback 只在 D1 `pending_oidc_bindings` 保存短时一次性记录，并用 HttpOnly、Secure、SameSite=Lax 的 pending cookie 将记录绑定到同一浏览器；state、nonce/PKCE verifier、OIDC code 和 callback cookie 均必须匹配且只能消费一次。

用户随后必须通过现有 GitHub OAuth 重新认证旧账号。GitHub callback 检测 pending cookie 后只建立旧 GitHub 账号会话并进入明确确认页；只有同源 POST “确认绑定”才以 D1 batch 原子插入 `oidc_identities(issuer, subject, user_id)` 并删除 pending 记录。取消、拒绝、过期、重放、主体已绑定、目标账号已有身份或并发唯一约束失败均不产生映射；冲突响应不会切换或合并学习数据。成功后 VoidID 登录复用 GitHub 账号的 user id、R2 快照和会话隔离。

管理员接口仍只返回公开账号资料和聚合统计，不返回 `oidc_identities`、pending 记录、R2 对象键或任何学习内容。

## GitHub OAuth 与会话

OAuth Web flow 只请求 `read:user`，使用随机 state 与 PKCE S256；state 通过带有效期条件的单条 `UPDATE ... RETURNING` 原子标记消费，避免并发重放，并保留到过期以免回调后立即重置限额。每个来源 IP 在滚动 10 分钟内最多创建 10 个 OAuth state；限额检查与 state 插入合并为一条 D1 条件写入。回调固定到 `APP_ORIGIN`，服务端调用 GitHub `/user` 取得公开账号资料，随后不保存 GitHub access token；会话使用随机 256-bit token，只将 SHA-256 摘要存入 D1。浏览器 Cookie 为 `HttpOnly; Secure; SameSite=Lax; Path=/`，30 天有效；退出登录会从 D1 撤销该会话。以上仍未用真实 OAuth 凭据验证。

限流键由 Cloudflare `CF-Connecting-IP` 在 Worker 内存中读取，并用从 GitHub OAuth Client Secret 派生的 HMAC 生成；D1 只保存 HMAC 摘要，不保存原始 IP。摘要仍是短期可关联的伪名数据，密钥轮换会在旧 state 过期前重置该来源的计数。过期 state 通过后续成功的登录发起请求清理；如果此后完全没有新的登录发起请求，过期行可能留在 D1 更久。精确 IP 限额可能让共享出口网络共同触发 429，也可能被 IPv6 地址轮换或分布式来源绕过。D1 方案减少同一来源可创建的 state，但每次尝试仍要执行一次限额查询；它不能替代 Cloudflare 边缘限流/WAF，也不能保证抵御分布式请求洪泛。

GitHub OAuth App 的 Authorization callback URL 必须是 `https://learn.boomdee.dpdns.org/api/auth/github/callback`。Worker 已绑定 `https://learn.boomdee.dpdns.org` 并部署，首页可正常访问；真实登录仍需设置 OAuth 凭据并实测。多个域名应先确认 GitHub OAuth App 的 callback URL 行为，不要假设每个预览域名都已允许。

## 管理员边界

只有 `ADMIN_GITHUB_IDS` 明确列出的 GitHub 数字 ID 才具有管理员权限；默认空值意味着没有管理员。管理员 API 只返回账号公开资料（GitHub ID、login、显示名、头像、创建时间）以及全局账号总数、具有快照的账号数和当前快照字节总量。管理员 API 不返回学习记录，也没有读取任何个人学习内容的查询接口。R2 对象键、用户数据与快照正文不会出现在管理员接口中。

`BOOMDEE` 的公开 GitHub 数字 ID 已核对为 `102970970`，并已配置为管理员；对应 D1 资料记录已预置，显示名存于 Worker secret。该记录不会创建登录会话；账号仍须通过 GitHub OAuth 完成身份验证。其他管理员应先核对 GitHub 数字 ID，再将其加入 `ADMIN_GITHUB_IDS`；多个 ID 用逗号分隔。不要把 GitHub access token 当作管理员 ID。

## 还需维护者配置的项目

1. CanaryLearning 专属 D1 数据库 `canarylearning` 和私有 R2 bucket `canarylearning-user-data` 已创建；真实 D1 ID 已写入 `wrangler.jsonc`，三条远端 migration 已应用，Worker 已绑定二者并部署。云端读写仍须在登录可用后验证。
2. 仍需配置 VoidID OIDC 的 `VOIDID_ISSUER`、`VOIDID_CLIENT_ID`、`VOIDID_CLIENT_SECRET`，并登记由 `APP_ORIGIN` 派生的 `/api/auth/voidid/callback`；随后再配置 GitHub OAuth App Client ID 与 Client Secret，并通过 `wrangler secret put GITHUB_CLIENT_ID` 和 `wrangler secret put GITHUB_CLIENT_SECRET` 写入 Worker secrets。
3. OAuth App 的 Authorization callback URL 必须设为 `https://learn.boomdee.dpdns.org/api/auth/github/callback`。Client ID/Secret 不得写入仓库。
4. 在 GitHub Actions secrets 配置 `CLOUDFLARE_ACCOUNT_ID` 与最小权限 `CLOUDFLARE_API_TOKEN`（需要部署 Worker 并应用 D1 migrations 的权限）。`deploy-workers.yml` 只允许 `main` 推送或从 `main` 手动触发，并要求 `production` environment；Cloudflare secrets 仅注入远端 migration 和部署步骤。GitHub Environment 的 required reviewers 与分支保护仍需在 GitHub 设置中确认。
5. VoidID 与 GitHub 的真实授权、回调、会话和云同步仍需在部署配置完成后验证；无效凭据不应自动切换账号。
6. 管理员 GitHub 数字 ID `102970970` 已配置，资料已在 D1 预置；登录会话仍须由本人完成 GitHub OAuth 登录后创建。

专用 D1 migration、管理员资料、Worker、Custom Domain 路由与管理员显示名 secret 已配置。OAuth 凭据尚待输入，GitHub Actions secrets 也未设置；真实 OAuth 与云同步功能仍未验证。此 Worker 由 Wrangler 直接部署，未绕过或更改只允许 `main` 的 Actions 部署条件。

## 本地命令

在 `apps/web` 下运行 `npm test`、`npm run build` 和 `npm run worker:dry-run`。要通过 Wrangler 使用本地 D1/R2 模拟，先运行 `npm run db:migrate:local`，再运行 `npm run worker:dev`。这些命令使用 Wrangler 本地状态，不连接线上 D1/R2；未配置 OAuth secrets 时登录端点会明确返回不可用。`npm run db:migrate:remote` 与 `npm run worker:deploy` 会改变线上资源，本地阶段不执行。
