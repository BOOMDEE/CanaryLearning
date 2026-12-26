import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AdminPage } from './admin-page';
import { getAuthAvailabilityOrUnavailable, getAuthSession, endSession, confirmOidcBinding, cancelOidcBinding, type AuthUser } from './auth-api';
import { AuthLoadingPage, SignInPage, OidcBindingPage, OidcBindingReauthPage } from './auth-pages';
import { LegacyDataClaimPage } from './legacy-data-claim';
import { ProfileForm } from '../profile/profile-form.tsx';
import { loadUserProfile, saveUserProfile } from '../profile/storage.ts';
import type { UserProfile } from '../profile/model.ts';
import {
  claimLegacyAnonymousLearningData,
  getAccountSetupChoice,
  hasAccountLearningData,
  hasLegacyAnonymousLearningData,
  saveAccountSetupChoice,
  setLearningStorageAccount,
} from '../../shared/scoped-storage';

const SESSION_CHANGE_SIGNAL = 'canarylearning-auth-session-change';

type AuthView =
  | { kind: 'loading' }
  | { kind: 'sign-in'; available: boolean; voididAvailable: boolean; githubAvailable: boolean; error: string | null }
  | { kind: 'profile'; user: AuthUser; profile: UserProfile | null }
  | { kind: 'claim'; user: AuthUser; accountHasData: boolean; error: string | null }
  | { kind: 'authenticated'; user: AuthUser }
  | { kind: 'oidc-binding'; user: AuthUser; error: string | null; busy: boolean }
  | { kind: 'oidc-binding-reauth'; user: AuthUser; error: string | null; busy: boolean }
  | { kind: 'error'; message: string };

interface AuthAppProps {
  children: (user: AuthUser, onLogout: () => void) => ReactNode;
}

function describeServiceError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return '暂时无法确认登录状态，请检查连接后重试。';
}

function announceSessionChange(): void {
  try {
    window.localStorage.setItem(SESSION_CHANGE_SIGNAL, String(Date.now()));
  } catch {
    // Focus/visibility checks still revalidate the shared session cookie.
  }
}

export function AuthApp({ children }: AuthAppProps) {
  const [view, setView] = useState<AuthView>({ kind: 'loading' });
  const activeUserId = useRef<string | null>(null);
  const refreshInFlight = useRef(false);
  const viewRef = useRef(view);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const refreshSession = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    try {
      const [session, availability] = await Promise.all([
        getAuthSession(),
        getAuthAvailabilityOrUnavailable(),
      ]);
      const available = availability.available;
      const voididAvailable = availability.voididAvailable;
      const githubAvailable = availability.githubAvailable;
      const authReason = new URLSearchParams(window.location.search).get('auth');
      const pendingBinding = authReason?.startsWith('oidc_binding_') || authReason === 'oidc_reauthentication_required';

      if (!session.authenticated || !session.user) {
        activeUserId.current = null;
        setLearningStorageAccount(null);
        setView({ kind: 'sign-in', available, voididAvailable: pendingBinding ? false : voididAvailable, githubAvailable, error: null });
        return;
      }

      const user = session.user;
      if (authReason === 'oidc_binding_confirm') {
        activeUserId.current = user.id;
        setLearningStorageAccount(user.githubId);
        setView((current) => current.kind === 'oidc-binding' ? { ...current, user } : { kind: 'oidc-binding', user, error: null, busy: false });
        return;
      }
      if (pendingBinding) {
        activeUserId.current = user.id;
        setLearningStorageAccount(user.githubId);
        const error = authReason === 'oidc_binding_account_mismatch'
          ? '本次 GitHub 认证账号与当前会话不一致；系统已拒绝绑定并保留当前会话。请使用同一账号重新认证，或取消绑定。'
          : authReason === 'oidc_reauthentication_required'
            ? '当前账号没有匹配的近期 GitHub 重新认证证明；没有建立绑定。请重新认证后再确认。'
            : authReason === 'oidc_binding_expired'
              ? '待绑定流程已过期；当前账号会话保持不变。请重新开始。'
              : null;
        setView((current) => current.kind === 'oidc-binding-reauth'
          ? { ...current, user, error, busy: false }
          : { kind: 'oidc-binding-reauth', user, error, busy: false });
        return;
      }
      if (activeUserId.current === user.id) {
        setView((current) => {
          if (current.kind === 'profile') return { ...current, user };
          if (current.kind === 'claim') return { ...current, user };
          if (current.kind === 'authenticated') return { kind: 'authenticated', user };
          if (current.kind === 'oidc-binding' || current.kind === 'oidc-binding-reauth') return { kind: 'authenticated', user };
          return current;
        });
        return;
      }

      setLearningStorageAccount(user.githubId);
      activeUserId.current = user.id;
      let profile: UserProfile | null;
      try {
        profile = loadUserProfile(user.githubId);
      } catch (error) {
        setView({ kind: 'error', message: `无法读取 Profile：${describeServiceError(error)}` });
        return;
      }

      if (profile === null) {
        setView({ kind: 'profile', user, profile: null });
        return;
      }

      const setupChoice = getAccountSetupChoice(user.githubId);
      if (setupChoice === null && hasLegacyAnonymousLearningData()) {
        setView({ kind: 'claim', user, accountHasData: hasAccountLearningData(user.githubId), error: null });
        return;
      }
      setView({ kind: 'authenticated', user });
    } catch (error) {
      activeUserId.current = null;
      setLearningStorageAccount(null);
      setView({ kind: 'error', message: describeServiceError(error) });
    } finally {
      refreshInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    const initialCheck = async () => {
      await refreshSession();
      if (disposed) return;
    };
    void initialCheck();

    const revalidateWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshSession();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === SESSION_CHANGE_SIGNAL) void refreshSession();
    };
    const interval = window.setInterval(() => void refreshSession(), 30_000);
    window.addEventListener('focus', revalidateWhenVisible);
    document.addEventListener('visibilitychange', revalidateWhenVisible);
    window.addEventListener('storage', handleStorage);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', revalidateWhenVisible);
      document.removeEventListener('visibilitychange', revalidateWhenVisible);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refreshSession]);

  const handleLogout = useCallback(async () => {
    try {
      await endSession();
      activeUserId.current = null;
      setLearningStorageAccount(null);
      setView({ kind: 'sign-in', available: false, voididAvailable: false, githubAvailable: false, error: null });
      announceSessionChange();
      const availability = await getAuthAvailabilityOrUnavailable();
      setView({ kind: 'sign-in', ...availability, error: null });
    } catch (error) {
      setView({ kind: 'error', message: `退出登录未成功：${describeServiceError(error)}` });
    }
  }, []);

  const cancelPendingBinding = useCallback(async () => {
    try {
      await cancelOidcBinding();
      window.history.replaceState({}, '', '/');
      await refreshSession();
    } catch (error) {
      setView((current) => current.kind === 'sign-in'
        ? { ...current, error: describeServiceError(error) }
        : current);
    }
  }, [refreshSession]);

  const chooseLegacyData = useCallback((choice: 'claimed' | 'kept-separate') => {
    const current = viewRef.current;
    if (current.kind !== 'claim') return;
    try {
      if (choice === 'claimed') {
        if (current.accountHasData) {
          throw new Error('此账号的本机空间已有数据；为避免覆盖，没有复制旧匿名资料。');
        }
        claimLegacyAnonymousLearningData(current.user.githubId);
      }
      saveAccountSetupChoice(current.user.githubId, choice);
      setView({ kind: 'authenticated', user: current.user });
    } catch (error) {
      setView({
        ...current,
        error: describeServiceError(error),
      });
    }
  }, []);

  const saveProfile = useCallback(async (profile: UserProfile) => {
    const current = viewRef.current;
    if (current.kind !== 'profile') return;

    saveUserProfile(current.user.githubId, profile);
    const setupChoice = getAccountSetupChoice(current.user.githubId);
    if (setupChoice === null && hasLegacyAnonymousLearningData()) {
      setView({
        kind: 'claim',
        user: current.user,
        accountHasData: hasAccountLearningData(current.user.githubId),
        error: null,
      });
      return;
    }
    setView({ kind: 'authenticated', user: current.user });
  }, []);

  if (view.kind === 'loading') return <AuthLoadingPage />;
  if (view.kind === 'error') {
    return (
      <main className="auth-error-page">
        <h1>暂时无法确认登录状态</h1>
        <p role="alert">{view.message}</p>
        <button className="button button-primary" type="button" onClick={() => void refreshSession()}>
          重新检查
        </button>
      </main>
    );
  }
  if (view.kind === 'sign-in') {
    return (
      <SignInPage
        oauthAvailable={view.available}
        voididAvailable={view.voididAvailable}
        githubAvailable={view.githubAvailable}
        serviceError={view.error}
        onRetry={() => void refreshSession()}
        onCancelBinding={() => void cancelPendingBinding()}
      />
    );
  }
  if (view.kind === 'oidc-binding') {
    const finish = async (action: 'confirm' | 'cancel') => {
      setView((current) => current.kind === 'oidc-binding' ? { ...current, busy: true, error: null } : current);
      try {
        if (action === 'confirm') await confirmOidcBinding(); else await cancelOidcBinding();
        window.history.replaceState({}, '', '/');
        await refreshSession();
      } catch (error) {
        setView((current) => current.kind === 'oidc-binding' ? { ...current, busy: false, error: describeServiceError(error) } : current);
      }
    };
    return <OidcBindingPage login={view.user.login} busy={view.busy} error={view.error} onConfirm={() => void finish('confirm')} onCancel={() => void finish('cancel')} />;
  }
  if (view.kind === 'profile') {
    return (
      <main className="legacy-claim-page" aria-labelledby="profile-page-title">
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
        <section className="legacy-claim-content">
          <p className="page-eyebrow">YOUR LEARNING PROFILE</p>
          <h1 id="profile-page-title">先完成你的 Profile</h1>
          <p>登录账号 @{view.user.login} 已准备好。完成后才会进入学习空间和旧资料认领流程。</p>
          <ProfileForm initialProfile={view.profile} onSave={saveProfile} />
        </section>
      </main>
    );
  }
  if (view.kind === 'oidc-binding-reauth') {
    const cancel = async () => {
      setView((current) => current.kind === 'oidc-binding-reauth' ? { ...current, busy: true, error: null } : current);
      try {
        await cancelOidcBinding();
        window.history.replaceState({}, '', '/');
        await refreshSession();
      } catch (error) {
        setView((current) => current.kind === 'oidc-binding-reauth' ? { ...current, busy: false, error: describeServiceError(error) } : current);
      }
    };
    return <OidcBindingReauthPage login={view.user.login} busy={view.busy} error={view.error} onCancel={() => void cancel()} />;
  }
  if (view.kind === 'claim') {
    return (
      <LegacyDataClaimPage
        user={view.user}
        accountHasData={view.accountHasData}
        error={view.error}
        onClaim={() => chooseLegacyData('claimed')}
        onKeepSeparate={() => chooseLegacyData('kept-separate')}
      />
    );
  }

  if (window.location.pathname === '/admin') {
    return <AdminPage user={view.user} onLogout={() => void handleLogout()} />;
  }
  return children(view.user, () => void handleLogout());
}
