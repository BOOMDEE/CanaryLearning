import { isUserProfile, normalizeUserProfile, type UserProfile } from './model.ts';

export const PROFILE_STORAGE_KEY_PREFIX = 'canarylearning.user.v1.';
const PROFILE_STORAGE_SUFFIX = 'profile.v1';

function assertGithubId(githubId: string): void {
  if (!/^\d{1,20}$/u.test(githubId)) {
    throw new Error('GitHub 数字用户 ID 格式无效。');
  }
}

export function getProfileStorageKey(githubId: string): string {
  assertGithubId(githubId);
  return `${PROFILE_STORAGE_KEY_PREFIX}${githubId}.${PROFILE_STORAGE_SUFFIX}`;
}

function defaultStorage(): Storage {
  return window.localStorage;
}

export function loadUserProfile(
  githubId: string,
  storage: Storage = defaultStorage(),
): UserProfile | null {
  const raw = storage.getItem(getProfileStorageKey(githubId));
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Profile 本地资料无法读取；请检查浏览器存储后重试。');
  }
  if (!isUserProfile(parsed)) {
    throw new Error('Profile 本地资料格式无效；请清理该账号的本地资料后重试。');
  }
  return normalizeUserProfile(parsed);
}

export function saveUserProfile(
  githubId: string,
  profile: UserProfile,
  storage: Storage = defaultStorage(),
): void {
  const normalized = normalizeUserProfile(profile);
  const key = getProfileStorageKey(githubId);
  const serialized = JSON.stringify(normalized);
  storage.setItem(key, serialized);
  if (storage.getItem(key) !== serialized) {
    throw new Error('Profile 保存校验失败；本次修改未确认写入，请检查浏览器存储后重试。');
  }
}
