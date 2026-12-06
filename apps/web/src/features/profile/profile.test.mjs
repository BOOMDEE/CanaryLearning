import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getProfileStorageKey,
  loadUserProfile,
  saveUserProfile,
} from './storage.ts';
import { validateUserProfile } from './model.ts';

class MemoryStorage {
  #values = new Map();
  get length() { return this.#values.size; }
  clear() { this.#values.clear(); }
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  key(index) { return [...this.#values.keys()][index] ?? null; }
  removeItem(key) { this.#values.delete(key); }
  setItem(key, value) { this.#values.set(String(key), String(value)); }
}

const profile = {
  agentName: '小 Canary',
  userName: '小林',
  learningStage: '成人自学',
  subjects: '英语、概率论',
  learningGoal: '建立每周稳定复习的习惯',
};

test('Profile uses an independent account-scoped key and keeps accounts separate', () => {
  const storage = new MemoryStorage();
  saveUserProfile('101', profile, storage);
  assert.equal(loadUserProfile('101', storage).userName, '小林');
  assert.equal(loadUserProfile('202', storage), null);
  assert.equal(getProfileStorageKey('101'), 'canarylearning.user.v1.101.profile.v1');
  assert.equal(storage.getItem('canarylearning.learning-hub.tasks.v1'), null);
});

test('Profile save normalizes values and does not add unrelated personal fields', () => {
  const storage = new MemoryStorage();
  saveUserProfile('303', { ...profile, userName: '  小周  ' }, storage);
  assert.deepEqual(loadUserProfile('303', storage), { ...profile, userName: '小周' });
  assert.equal(Object.keys(loadUserProfile('303', storage)).sort().join(','), 'agentName,learningGoal,learningStage,subjects,userName');
});

test('invalid or malformed stored Profile is visible to the caller', () => {
  const storage = new MemoryStorage();
  storage.setItem(getProfileStorageKey('404'), '{bad json');
  assert.throws(() => loadUserProfile('404', storage), /无法读取/u);
  assert.equal(validateUserProfile({ ...profile, learningGoal: ' ' }), '请填写学习目标。');
});

test('storage errors are not swallowed during Profile save', () => {
  const failingStorage = {
    getItem() { return null; },
    setItem() { throw new Error('storage blocked'); },
  };
  assert.throws(() => saveUserProfile('505', profile, failingStorage), /storage blocked/u);
});
