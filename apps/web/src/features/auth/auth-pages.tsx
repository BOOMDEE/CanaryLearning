interface SignInPageProps {
  oauthAvailable: boolean;
  serviceError: string | null;
  onRetry: () => void;
}

const AUTH_MESSAGES: Record<string, string> = {
  denied: '你取消了 GitHub 授权，没有创建登录会话。',
  invalid_state: '登录验证已过期或无法匹配，请重新发起登录。',
  exchange_failed: 'GitHub 未完成授权码交换，请稍后重试。',
  profile_failed: '暂时无法读取 GitHub 公开账号资料，请稍后重试。',
  session_failed: '暂时无法创建登录会话，请稍后重试。',
};

export function SignInPage({ oauthAvailable, serviceError, onRetry }: SignInPageProps) {
  const reason = new URLSearchParams(window.location.search).get('auth');
  const authMessage = reason ? AUTH_MESSAGES[reason] : null;

  return (
    <main className="auth-page">
      <header className="auth-topbar">
        <a className="brand" href="/" aria-label="CanaryLearning">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M7.5 20.7c0-7.1 4.4-12 14.5-13.2-.2 10.2-5.1 17.1-12.2 17.1-1.7 0-2.3-1.4-2.3-3.9Z" />
              <path d="M8.5 24.2c3.7-4.8 7.4-8 12.2-11.2" />
              <path d="M20.1 7.8c2.4.3 4.1 1.1 5.3 2.8" />
            </svg>
          </span>
          <span className="brand-name">CanaryLearning</span>
        </a>
        <span className="auth-topbar-label">学习资料由你掌控</span>
      </header>

      <section className="auth-main" aria-labelledby="auth-title">
        <div className="auth-intro">
          <span className="auth-kicker">YOUR LEARNING, YOUR SPACE</span>
          <h1 id="auth-title">先登录，<br />再继续学习。</h1>
          <p>使用 GitHub 账号进入个人学习空间。登录后，你可以在自己的设备间同步学习资料。</p>
        </div>

        <section className="auth-panel" aria-labelledby="auth-panel-title">
          <div className="auth-panel-heading">
            <span className="auth-step" aria-hidden="true">01</span>
            <div>
              <h2 id="auth-panel-title">安全登录</h2>
              <p>使用 GitHub OAuth 验证身份，不需要在 CanaryLearning 设置密码。</p>
            </div>
          </div>

          {serviceError && (
            <div className="auth-alert" role="alert">
              <p>{serviceError}</p>
              <button className="button button-secondary" type="button" onClick={onRetry}>
                重新检查
              </button>
            </div>
          )}
          {authMessage && <p className="auth-notice" role="status">{authMessage}</p>}

          {oauthAvailable ? (
            <a className="button button-primary auth-login-button" href="/api/auth/github">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 .8a11.2 11.2 0 0 0-3.54 21.83c.56.1.76-.24.76-.54v-2.1c-3.1.67-3.76-1.32-3.76-1.32-.5-1.29-1.24-1.63-1.24-1.63-1.01-.69.08-.68.08-.68 1.12.08 1.7 1.15 1.7 1.15.99 1.7 2.6 1.21 3.23.93.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.21 1.15-2.99-.12-.28-.5-1.42.11-2.95 0 0 .94-.3 3.08 1.14a10.7 10.7 0 0 1 5.6 0c2.14-1.44 3.08-1.14 3.08-1.14.61 1.53.23 2.67.11 2.95.72.78 1.15 1.77 1.15 2.99 0 4.29-2.61 5.23-5.1 5.51.4.35.75 1.02.75 2.06v3.05c0 .3.2.65.77.54A11.2 11.2 0 0 0 12 .8Z" />
              </svg>
              使用 GitHub 登录
            </a>
          ) : (
            <div className="auth-unavailable" role="status">
              <strong>登录暂不可用</strong>
              <p>需要先配置 GitHub OAuth Client ID/Secret，以及 Cloudflare D1 与私有 R2 绑定。</p>
            </div>
          )}

          <div className="auth-data-note">
            <h3>登录会使用什么？</h3>
            <ul>
              <li>仅请求 GitHub 公开用户资料（read:user），不请求邮箱或代码仓库权限。</li>
              <li>OAuth token 只在服务端读取一次身份资料，不保存在浏览器或数据库。</li>
              <li>登录后，本地学习数据会在安全初始化时同步至你账号私有的 R2 快照；管理员没有学习内容读取接口。</li>
            </ul>
          </div>
        </section>
      </section>

      <footer className="auth-footer">
        <span>CanaryLearning</span>
        <span>登录状态由 HttpOnly 会话 Cookie 保护</span>
      </footer>
    </main>
  );
}

export function AuthLoadingPage() {
  return (
    <main className="auth-loading" aria-live="polite" aria-busy="true">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M7.5 20.7c0-7.1 4.4-12 14.5-13.2-.2 10.2-5.1 17.1-12.2 17.1-1.7 0-2.3-1.4-2.3-3.9Z" />
          <path d="M8.5 24.2c3.7-4.8 7.4-8 12.2-11.2" />
          <path d="M20.1 7.8c2.4.3 4.1 1.1 5.3 2.8" />
        </svg>
      </span>
      <p>正在确认登录状态……</p>
    </main>
  );
}
