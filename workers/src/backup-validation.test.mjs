import assert from 'node:assert/strict';
import test from 'node:test';
import { getCloudObjectKey, isCloudBackupV2 } from './backup-validation.ts';

function emptyBackup() {
  return {
    format: 'canarylearning.local-data-backup',
    schemaVersion: 2,
    exportedAt: '2026-12-06T00:00:00.000Z',
    data: {
      learningHub: { tasks: [] },
      recallStudio: { cards: [] },
      mistakeBook: { entries: [] },
      knowledgeSpace: { notes: [] },
      podcastStudio: { projects: [] },
    },
  };
}

test('accepts a valid empty schema-v2 backup', () => {
  assert.equal(isCloudBackupV2(emptyBackup()), true);
});

test('rejects unknown modules, duplicate IDs, and invalid fields', () => {
  const unknownModule = emptyBackup();
  unknownModule.data.extra = { records: [] };
  assert.equal(isCloudBackupV2(unknownModule), false);

  const duplicateIds = emptyBackup();
  duplicateIds.data.learningHub.tasks = [
    { id: 'task-1', title: 'Read', completed: false, createdAt: '2026-12-06T00:00:00.000Z' },
    { id: 'task-1', title: 'Write', completed: false, createdAt: '2026-12-06T00:00:00.000Z' },
  ];
  assert.equal(isCloudBackupV2(duplicateIds), false);

  const invalidStatus = emptyBackup();
  invalidStatus.data.recallStudio.cards = [
    { id: 'card-1', question: 'Q', answer: 'A', status: 'unknown', createdAt: '2026-12-06T00:00:00.000Z' },
  ];
  assert.equal(isCloudBackupV2(invalidStatus), false);
});

test('accepts record IDs longer than the old server-only 200-character limit', () => {
  const backup = emptyBackup();
  backup.data.learningHub.tasks = [
    {
      id: 'x'.repeat(256),
      title: 'A valid task',
      completed: false,
      createdAt: '2026-12-06T00:00:00.000Z',
    },
  ];
  assert.equal(isCloudBackupV2(backup), true);
});

test('R2 object keys are namespaced by an internal user ID and use unique immutable revisions', () => {
  const first = getCloudObjectKey('account-a', 3);
  const second = getCloudObjectKey('account-a', 3);
  const otherAccount = getCloudObjectKey('account-b', 3);

  assert.match(first, /^users\/account-a\/snapshots\/3-.+\.json$/);
  assert.notEqual(first, second);
  assert.match(otherAccount, /^users\/account-b\/snapshots\/3-.+\.json$/);
  assert.notEqual(first, otherAccount);
});
