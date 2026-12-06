import type { RecallAiSettings } from '../auth/auth-api';
import { createLearningStorageForAccount } from '../../shared/scoped-storage';

export const RECALL_AI_SETTINGS_KEY = 'canarylearning.recall-ai-settings.v1';

export function loadRecallAiSettings(githubId: string): Partial<RecallAiSettings> | null {
  try {
    const raw = createLearningStorageForAccount(githubId).getItem(RECALL_AI_SETTINGS_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const result: Partial<RecallAiSettings> = {};
    if (typeof record.model === 'string') result.model = record.model as RecallAiSettings['model'];
    if (typeof record.temperature === 'number' && Number.isFinite(record.temperature)) {
      result.temperature = record.temperature;
    }
    if (typeof record.outputTokens === 'number' && Number.isSafeInteger(record.outputTokens)) {
      result.outputTokens = record.outputTokens;
    }
    return result;
  } catch {
    return null;
  }
}

export function saveRecallAiSettings(githubId: string, settings: RecallAiSettings): void {
  createLearningStorageForAccount(githubId).setItem(RECALL_AI_SETTINGS_KEY, JSON.stringify(settings));
}
