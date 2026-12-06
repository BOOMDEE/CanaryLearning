import assert from 'node:assert/strict';
import test from 'node:test';
import {
  claimLegacyAnonymousLearningData,
  createLearningStorageForAccount,
  getLearningStorage,
  getScopedLearningStorageKey,
  isScopedLearningStorageEvent,
  LEARNING_STORAGE_KEYS,
  setLearningStorageAccount,
} from '../../shared/scoped-storage.ts';

class MemoryStorage {
  #values = new Map();

  get length() {
    return this.#values.size;
  }

  clear() {
    this.#values.clear();
  }

  getItem(key) {
    return this.#values.has(key) ? this.#values.get(key) : null;
  }

  key(index) {
    return [...this.#values.keys()][index] ?? null;
  }

  removeItem(key) {
    this.#values.delete(key);
  }

  setItem(key, value) {
    this.#values.set(String(key), String(value));
  }
}

function withStorage(run) {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage },
  });
  setLearningStorageAccount(null);
  try {
    run(storage);
  } finally {
    setLearningStorageAccount(null);
    delete globalThis.window;
  }
}

test('anonymous legacy data stays invisible to an account until explicitly copied', () => {
  withStorage((storage) => {
    const legacyKey = LEARNING_STORAGE_KEYS[0];
    storage.setItem(legacyKey, '[{"id":"legacy"}]');
    setLearningStorageAccount('101');

    assert.equal(getLearningStorage().getItem(legacyKey), null);
    assert.equal(createLearningStorageForAccount('101').getItem(legacyKey), null);
    setLearningStorageAccount(null);
    assert.equal(getLearningStorage().getItem(legacyKey), '[{"id":"legacy"}]');
  });
});

test('two GitHub IDs read and write separate storage namespaces', () => {
  withStorage((storage) => {
    const logicalKey = LEARNING_STORAGE_KEYS[0];
    const accountA = createLearningStorageForAccount('101');
    const accountB = createLearningStorageForAccount('202');

    accountA.setItem(logicalKey, 'A');
    accountB.setItem(logicalKey, 'B');

    assert.equal(accountA.getItem(logicalKey), 'A');
    assert.equal(accountB.getItem(logicalKey), 'B');
    assert.equal(storage.getItem(getScopedLearningStorageKey(logicalKey, '101')), 'A');
    assert.equal(storage.getItem(getScopedLearningStorageKey(logicalKey, '202')), 'B');
  });
});

test('explicit claim copies legacy data, keeps the original, and refuses to overwrite account data', () => {
  withStorage((storage) => {
    const logicalKey = LEARNING_STORAGE_KEYS[1];
    const legacyValue = '[{"id":"legacy-card"}]';
    storage.setItem(logicalKey, legacyValue);

    assert.equal(claimLegacyAnonymousLearningData('303'), 1);
    const account = createLearningStorageForAccount('303');
    assert.equal(account.getItem(logicalKey), legacyValue);
    assert.equal(storage.getItem(logicalKey), legacyValue);

    account.setItem(LEARNING_STORAGE_KEYS[0], 'existing-account-data');
    assert.throws(() => claimLegacyAnonymousLearningData('303'), /已有数据/u);
    assert.equal(account.getItem(LEARNING_STORAGE_KEYS[0]), 'existing-account-data');
    assert.equal(account.getItem(logicalKey), legacyValue);
    assert.equal(storage.getItem(logicalKey), legacyValue);
  });
});

test('switching A → B → A returns to each account’s independent data', () => {
  withStorage(() => {
    const logicalKey = LEARNING_STORAGE_KEYS[2];
    setLearningStorageAccount('101');
    getLearningStorage().setItem(logicalKey, 'A-data');
    setLearningStorageAccount('202');
    getLearningStorage().setItem(logicalKey, 'B-data');
    assert.equal(getLearningStorage().getItem(logicalKey), 'B-data');
    setLearningStorageAccount('101');
    assert.equal(getLearningStorage().getItem(logicalKey), 'A-data');
  });
});

test('cross-tab storage events can be matched to an explicit account namespace', () => {
  const logicalKey = LEARNING_STORAGE_KEYS[0];
  const keyA = getScopedLearningStorageKey(logicalKey, '101');
  const keyB = getScopedLearningStorageKey(logicalKey, '202');

  assert.equal(isScopedLearningStorageEvent(keyA, [logicalKey], '101'), true);
  assert.equal(isScopedLearningStorageEvent(keyB, [logicalKey], '101'), false);
  assert.equal(isScopedLearningStorageEvent('unrelated-key', [logicalKey], '101'), false);
});
