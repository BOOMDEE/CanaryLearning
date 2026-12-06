export const LEARNING_STORAGE_KEYS = [
  'canarylearning.learning-hub.tasks.v1',
  'canarylearning.recall-studio.cards.v1',
  'canarylearning.mistake-book.entries.v1',
  'canarylearning.knowledge-space.notes.v1',
  'canarylearning.podcast-studio.projects.v1',
] as const;

const APP_KEY_PREFIX = 'canarylearning.';
const ACCOUNT_KEY_PREFIX = 'canarylearning.user.v1.';
const ACCOUNT_SETUP_PREFIX = 'canarylearning.account-setup.v1.';
let activeGithubId: string | null = null;

function assertGithubId(githubId: string): void {
  if (!/^\d{1,20}$/u.test(githubId)) {
    throw new Error('GitHub 数字用户 ID 格式无效。');
  }
}

function accountPrefix(githubId: string): string {
  assertGithubId(githubId);
  return `${ACCOUNT_KEY_PREFIX}${githubId}.`;
}

export function setLearningStorageAccount(githubId: string | null): void {
  if (githubId !== null) assertGithubId(githubId);
  activeGithubId = githubId;
}

export function getLearningStorageAccount(): string | null {
  return activeGithubId;
}

export function getScopedLearningStorageKey(
  logicalKey: string,
  githubId: string | null = activeGithubId,
): string {
  if (githubId === null || !logicalKey.startsWith(APP_KEY_PREFIX)) return logicalKey;
  return `${accountPrefix(githubId)}${logicalKey.slice(APP_KEY_PREFIX.length)}`;
}

export function isScopedLearningStorageEvent(
  actualKey: string | null,
  logicalKeys: readonly string[],
  githubId: string | null = activeGithubId,
): boolean {
  return (
    actualKey === null ||
    logicalKeys.some((logicalKey) => getScopedLearningStorageKey(logicalKey, githubId) === actualKey)
  );
}

function defaultStorage(): Storage {
  return window.localStorage;
}

class ScopedLearningStorage implements Storage {
  private readonly githubId: string | null;
  private readonly storageProvider: () => Storage;

  constructor(githubId: string | null, storageProvider: () => Storage) {
    this.githubId = githubId;
    this.storageProvider = storageProvider;
  }

  get length(): number {
    const storage = this.storageProvider();
    const prefix = this.githubId === null ? APP_KEY_PREFIX : accountPrefix(this.githubId);
    let count = 0;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key || !key.startsWith(prefix)) continue;
      if (this.githubId === null && key.startsWith(ACCOUNT_KEY_PREFIX)) continue;
      if (key.startsWith(ACCOUNT_SETUP_PREFIX)) continue;
      count += 1;
    }
    return count;
  }

  clear(): void {
    const storage = this.storageProvider();
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key) continue;
      const prefix = this.githubId === null ? APP_KEY_PREFIX : accountPrefix(this.githubId);
      if (!key.startsWith(prefix) || key.startsWith(ACCOUNT_SETUP_PREFIX)) continue;
      if (this.githubId === null && key.startsWith(ACCOUNT_KEY_PREFIX)) continue;
      keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  }

  getItem(key: string): string | null {
    return this.storageProvider().getItem(getScopedLearningStorageKey(key, this.githubId));
  }

  key(index: number): string | null {
    if (!Number.isInteger(index) || index < 0) return null;
    const storage = this.storageProvider();
    const prefix = this.githubId === null ? APP_KEY_PREFIX : accountPrefix(this.githubId);
    const keys: string[] = [];
    for (let position = 0; position < storage.length; position += 1) {
      const physicalKey = storage.key(position);
      if (!physicalKey || !physicalKey.startsWith(prefix)) continue;
      if (this.githubId === null && physicalKey.startsWith(ACCOUNT_KEY_PREFIX)) continue;
      if (physicalKey.startsWith(ACCOUNT_SETUP_PREFIX)) continue;
      keys.push(
        this.githubId === null
          ? physicalKey
          : `${APP_KEY_PREFIX}${physicalKey.slice(accountPrefix(this.githubId).length)}`,
      );
    }
    return keys[index] ?? null;
  }

  removeItem(key: string): void {
    this.storageProvider().removeItem(getScopedLearningStorageKey(key, this.githubId));
  }

  setItem(key: string, value: string): void {
    this.storageProvider().setItem(getScopedLearningStorageKey(key, this.githubId), value);
  }
}

export function getLearningStorage(): Storage {
  return new ScopedLearningStorage(activeGithubId, defaultStorage);
}

export function createLearningStorageForAccount(
  githubId: string,
  storageProvider: () => Storage = defaultStorage,
): Storage {
  assertGithubId(githubId);
  return new ScopedLearningStorage(githubId, storageProvider);
}

export function hasLegacyAnonymousLearningData(storage: Storage = defaultStorage()): boolean {
  return LEARNING_STORAGE_KEYS.some((key) => storage.getItem(key) !== null);
}

export function hasAccountLearningData(
  githubId: string,
  storage: Storage = defaultStorage(),
): boolean {
  const prefix = accountPrefix(githubId);
  return LEARNING_STORAGE_KEYS.some((key) =>
    storage.getItem(`${prefix}${key.slice(APP_KEY_PREFIX.length)}`) !== null,
  );
}

export function claimLegacyAnonymousLearningData(
  githubId: string,
  storage: Storage = defaultStorage(),
): number {
  const prefix = accountPrefix(githubId);
  const source = LEARNING_STORAGE_KEYS.map((key) => [key, storage.getItem(key)] as const);
  const copiedCount = source.filter(([, value]) => value !== null).length;
  if (copiedCount === 0) return 0;
  if (hasAccountLearningData(githubId, storage)) {
    throw new Error('此账号的本机空间已有数据；为避免覆盖，没有复制旧匿名数据。');
  }

  const attempted: string[] = [];
  try {
    for (const [logicalKey, value] of source) {
      if (value === null) continue;
      const destinationKey = `${prefix}${logicalKey.slice(APP_KEY_PREFIX.length)}`;
      attempted.push(destinationKey);
      storage.setItem(destinationKey, value);
    }
    for (const [logicalKey, value] of source) {
      const destinationKey = `${prefix}${logicalKey.slice(APP_KEY_PREFIX.length)}`;
      if (storage.getItem(destinationKey) !== value) {
        throw new Error('copy-verification-failed');
      }
    }
    return copiedCount;
  } catch {
    for (const destinationKey of attempted.reverse()) {
      try {
        storage.removeItem(destinationKey);
      } catch {
        // The legacy source remains untouched even if rollback cannot remove a partial copy.
      }
    }
    throw new Error('复制旧本机资料失败；原匿名资料未删除，请检查浏览器存储后重试。');
  }
}

export type AccountSetupChoice = 'claimed' | 'kept-separate';

export function getAccountSetupChoice(
  githubId: string,
  storage: Storage = defaultStorage(),
): AccountSetupChoice | null {
  const value = storage.getItem(`${ACCOUNT_SETUP_PREFIX}${githubId}`);
  return value === 'claimed' || value === 'kept-separate' ? value : null;
}

export function saveAccountSetupChoice(
  githubId: string,
  choice: AccountSetupChoice,
  storage: Storage = defaultStorage(),
): void {
  assertGithubId(githubId);
  storage.setItem(`${ACCOUNT_SETUP_PREFIX}${githubId}`, choice);
}
