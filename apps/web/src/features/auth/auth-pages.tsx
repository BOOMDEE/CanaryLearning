import { ThreeUiCommunityDotBorderButton } from './threeui-community-dot-border-button';
import './threeui-community-dot-border-button.css';

export function OidcBindingPage({ login, onConfirm, onCancel, error, busy }: { login: string; onConfirm: () => void; onCancel: () => void; error: string | null; busy: boolean }) {
  return <main className="legacy-claim-page" aria-labelledby="oidc-binding-title">
    <section className="legacy-claim-content">
      <p className="page-eyebrow">EXPLICIT ACCOUNT LINKING</p>
      <h1 id="oidc-binding-title">确认绑定 VoidID 账号</h1>
      <p>你刚刚通过 VoidID 认证，但这个 issuer + subject 尚未绑定到 CanaryLearning。GitHub OAuth 已重新认证旧账号 <strong>@{login}</strong>。</p>
      <p className="auth-notice" role="status">只有点击“确认绑定”才会建立身份映射；不会按邮箱自动合并，也不会创建新的学习账号。</p>
      {error && <p className="auth-alert" role="alert">{error}</p>}
      <div className="legacy-claim-actions">
        <button className="button button-primary" type="button" disabled={busy} onClick={onConfirm}>确认绑定并继续</button>
        <button className="button button-secondary" type="button" disabled={busy} onClick={onCancel}>取消，不建立绑定</button>
      </div>
    </section>
  </main>;
}

export function OidcBindingReauthPage({ login, onCancel, error, busy }: { login: string; onCancel: () => void; error: string | null; busy: boolean }) {
  return <main className="legacy-claim-page" aria-labelledby="oidc-reauth-title">
    <section className="legacy-claim-content">
      <p className="page-eyebrow">VERIFY EXISTING ACCOUNT</p>
      <h1 id="oidc-reauth-title">重新认证当前 GitHub 账号</h1>
      <p>当前 CanaryLearning 会话属于 <strong>@{login}</strong>。为保留现有会话，必须使用同一 GitHub 账号重新认证；如果认证的是另一个账号，系统会拒绝绑定。</p>
      {error && <p className="auth-alert" role="alert">{error}</p>}
      <div className="legacy-claim-actions">
        <a className="button button-primary" href="/api/auth/github">使用 GitHub 重新认证</a>
        <button className="button button-secondary" type="button" disabled={busy} onClick={onCancel}>取消绑定，继续使用当前账号</button>
      </div>
    </section>
  </main>;
}
interface SignInPageProps {
  oauthAvailable: boolean;
  voididAvailable: boolean;
  githubAvailable: boolean;
  serviceError: string | null;
  onRetry: () => void;
  onCancelBinding: () => void;
}

const AUTH_MESSAGES: Record<string, string> = {
  denied: '你取消了 GitHub 授权，没有创建登录会话。',
  invalid_state: '登录验证已过期或无法匹配，请重新发起登录。',
  exchange_failed: 'GitHub 未完成授权码交换，请稍后重试。',
  profile_failed: '暂时无法读取 GitHub 公开账号资料，请稍后重试。',
  session_failed: '暂时无法创建登录会话，请稍后重试。',
  voidid_unavailable: 'VoidID 发现或服务暂时不可达；可改用 GitHub 备用登录。',
  voidid_invalid_state: 'VoidID 登录验证已过期或无法匹配，请重新发起登录。',
  voidid_exchange_failed: 'VoidID 未完成授权码交换；未静默切换账号，请选择 GitHub 备用登录。',
  voidid_profile_failed: 'VoidID 未返回可用身份资料；未静默切换账号，请选择 GitHub 备用登录。',
  voidid_invalid_nonce: 'VoidID nonce 校验失败；没有创建会话或绑定，请重新登录。',
  oidc_binding_required: 'VoidID 身份尚未绑定。请先登录现有 GitHub 账号，再重新开始 VoidID 登录并明确确认绑定。',
  oidc_binding_session_required: '当前没有有效的 GitHub 会话，不能证明这是现有账号的重新认证。请取消待绑定流程，先登录原 GitHub 账号，再重新开始 VoidID 登录。',
  oidc_binding_account_mismatch: '本次 GitHub 认证账号与当前会话不一致；系统已拒绝绑定并保留当前会话。请使用同一账号重新认证，或取消绑定。',
  oidc_binding_expired: '待绑定流程已过期或与本次 GitHub 认证不匹配；没有建立绑定。请重新开始。',
  oidc_reauthentication_required: '当前账号没有匹配的近期 GitHub 重新认证证明；没有建立绑定。请重新认证后再确认。',
  oidc_binding_unavailable: '待绑定身份暂时无法保存；没有建立映射，请重新开始。',
};

export function SignInPage({ oauthAvailable, voididAvailable, githubAvailable, serviceError, onRetry, onCancelBinding }: SignInPageProps) {
  const reason = new URLSearchParams(window.location.search).get('auth');
  const authMessage = reason ? AUTH_MESSAGES[reason] : null;
  const pendingBinding = reason?.startsWith('oidc_binding_') || reason === 'oidc_reauthentication_required';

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
          <p>优先使用 VoidID 进入个人学习空间；VoidID 服务不可达时仍可使用 GitHub OAuth。登录后，你可以在自己的设备间同步学习资料。</p>
        </div>

        <section className="auth-panel" aria-labelledby="auth-panel-title">
          <div className="auth-panel-heading">
            <span className="auth-step" aria-hidden="true">01</span>
            <div>
              <h2 id="auth-panel-title">安全登录</h2>
              <p>VoidID 为主要身份提供方；VoidID 发现或服务网络故障时可回退到 GitHub OAuth。</p>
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

          {voididAvailable && !pendingBinding && (
            <ThreeUiCommunityDotBorderButton className="button button-primary auth-login-button" href="/api/auth/voidid">
              <span aria-hidden="true">↗</span>
              使用 VoidID 登录（主要方式）
            </ThreeUiCommunityDotBorderButton>
          )}
          {githubAvailable ? (
            <ThreeUiCommunityDotBorderButton className="button button-secondary auth-login-button" href="/api/auth/github">
              <span aria-hidden="true">◉</span>
              使用 GitHub 登录（备用）
            </ThreeUiCommunityDotBorderButton>
          ) : (
            <div className="auth-unavailable" role="status">
              <strong>GitHub 登录暂不可用</strong>
              <p>需要配置 GitHub OAuth；VoidID 服务不可达时将无法使用此备用方式。</p>
            </div>
          )}
          {pendingBinding && (
            <button className="button button-secondary auth-login-button" type="button" onClick={onCancelBinding}>
              取消待绑定，先登录现有 GitHub 账号
            </button>
          )}

          <div className="auth-data-note">
            <h3>登录会使用什么？</h3>
            <ul>
              <li>未绑定的 VoidID 身份不会自动建号或按邮箱合并；必须先 GitHub 重新认证，再由你明确确认绑定。</li>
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
