/// <reference types="@cloudflare/workers-types" />

export const RECALL_AI_MODEL = '@cf/zai-org/glm-4.7-flash';
export const MIN_RECALL_SOURCE_LENGTH = 80;
export const MAX_RECALL_SOURCE_LENGTH = 4_000;
export const MAX_RECALL_AI_REQUEST_BYTES = 20 * 1024;
export const MAX_RECALL_AI_DRAFTS = 5;
export const RECALL_AI_USER_DAILY_LIMIT = 5;
export const RECALL_AI_PROJECT_DAILY_LIMIT = 50;
export const RECALL_AI_DAY_MS = 24 * 60 * 60 * 1000;

export interface RecallAiDraft {
  question: string;
  answer: string;
  evidence: string;
}

interface RecallAiUserQuotaRow {
  daily_window_started_at: number;
  daily_generation_count: number;
}

export type RecallAiQuotaResult =
  | { allowed: true }
  | { allowed: false; scope: 'user' | 'project'; retryAfterSeconds: number };

export function parseRecallSourceText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const sourceText = value.trim();
  if (
    sourceText.length < MIN_RECALL_SOURCE_LENGTH ||
    sourceText.length > MAX_RECALL_SOURCE_LENGTH
  ) {
    return null;
  }
  return sourceText;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJsonResponse(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu);
  return JSON.parse(fenced?.[1] ?? trimmed) as unknown;
}

function modelResponseText(result: unknown): string | null {
  if (!isObject(result)) return null;
  if (typeof result.response === 'string') return result.response;
  if (!Array.isArray(result.choices)) return null;

  const firstChoice = result.choices[0];
  if (!isObject(firstChoice) || !isObject(firstChoice.message)) return null;
  return typeof firstChoice.message.content === 'string' ? firstChoice.message.content : null;
}

export function parseRecallAiDrafts(result: unknown, sourceText: string): RecallAiDraft[] | null {
  const responseText = modelResponseText(result);
  if (responseText === null) return null;

  let decoded: unknown;
  try {
    decoded = parseJsonResponse(responseText);
  } catch {
    return null;
  }
  if (!isObject(decoded) || !Array.isArray(decoded.cards)) return null;
  if (decoded.cards.length < 2 || decoded.cards.length > MAX_RECALL_AI_DRAFTS) return null;

  const drafts: RecallAiDraft[] = [];
  const seenQuestions = new Set<string>();
  for (const entry of decoded.cards) {
    if (
      !isObject(entry) ||
      typeof entry.question !== 'string' ||
      typeof entry.answer !== 'string' ||
      typeof entry.evidence !== 'string'
    ) {
      return null;
    }

    const question = entry.question.trim();
    const answer = entry.answer.trim();
    const evidence = entry.evidence.trim();
    const normalizedQuestion = question.toLowerCase();
    const savedAnswerLength = `AI 草稿参考答案（请核对）：${answer}\n\n原文依据：「${evidence}」`.length;
    if (
      question.length < 2 ||
      question.length > 240 ||
      answer.length < 2 ||
      savedAnswerLength > 2_400 ||
      evidence.length < 4 ||
      evidence.length > 180 ||
      !sourceText.includes(evidence) ||
      seenQuestions.has(normalizedQuestion)
    ) {
      return null;
    }

    seenQuestions.add(normalizedQuestion);
    drafts.push({ question, answer, evidence });
  }
  return drafts;
}

export async function consumeRecallAiQuota(
  database: D1Database,
  userId: string,
  nowMs = Date.now(),
): Promise<RecallAiQuotaResult> {
  if (!userId || !Number.isSafeInteger(nowMs) || nowMs < 0) {
    throw new Error('invalid-recall-ai-quota-input');
  }

  const dailyWindowStartedAt = Math.floor(nowMs / RECALL_AI_DAY_MS) * RECALL_AI_DAY_MS;
  const globalAdmitted = await database
    .prepare(
      `INSERT INTO recall_ai_global_quota (
         scope, daily_window_started_at, daily_generation_count
       ) VALUES ('project', ?, 1)
       ON CONFLICT(scope) DO UPDATE SET
         daily_window_started_at = CASE
           WHEN recall_ai_global_quota.daily_window_started_at < excluded.daily_window_started_at
           THEN excluded.daily_window_started_at
           ELSE recall_ai_global_quota.daily_window_started_at
         END,
         daily_generation_count = CASE
           WHEN recall_ai_global_quota.daily_window_started_at < excluded.daily_window_started_at
           THEN 1
           ELSE recall_ai_global_quota.daily_generation_count + 1
         END
       WHERE recall_ai_global_quota.daily_window_started_at < excluded.daily_window_started_at
          OR recall_ai_global_quota.daily_generation_count < ?
       RETURNING daily_generation_count`,
    )
    .bind(dailyWindowStartedAt, RECALL_AI_PROJECT_DAILY_LIMIT)
    .first<{ daily_generation_count: number }>();

  if (!globalAdmitted) {
    return {
      allowed: false,
      scope: 'project',
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((dailyWindowStartedAt + RECALL_AI_DAY_MS - nowMs) / 1000),
      ),
    };
  }

  let userAdmitted: RecallAiUserQuotaRow | null;
  try {
    userAdmitted = await database
      .prepare(
        `INSERT INTO recall_ai_user_quota (
           user_id, daily_window_started_at, daily_generation_count
         ) VALUES (?, ?, 1)
         ON CONFLICT(user_id) DO UPDATE SET
           daily_window_started_at = CASE
             WHEN recall_ai_user_quota.daily_window_started_at < excluded.daily_window_started_at
             THEN excluded.daily_window_started_at
             ELSE recall_ai_user_quota.daily_window_started_at
           END,
           daily_generation_count = CASE
             WHEN recall_ai_user_quota.daily_window_started_at < excluded.daily_window_started_at
             THEN 1
             ELSE recall_ai_user_quota.daily_generation_count + 1
           END
         WHERE recall_ai_user_quota.daily_window_started_at < excluded.daily_window_started_at
            OR recall_ai_user_quota.daily_generation_count < ?
         RETURNING daily_window_started_at, daily_generation_count`,
      )
      .bind(userId, dailyWindowStartedAt, RECALL_AI_USER_DAILY_LIMIT)
      .first<RecallAiUserQuotaRow>();
  } catch (error) {
    await refundRecallAiProjectQuota(database, dailyWindowStartedAt);
    throw error;
  }

  if (userAdmitted) return { allowed: true };

  await refundRecallAiProjectQuota(database, dailyWindowStartedAt);
  return {
    allowed: false,
    scope: 'user',
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((dailyWindowStartedAt + RECALL_AI_DAY_MS - nowMs) / 1000),
    ),
  };
}

async function refundRecallAiProjectQuota(database: D1Database, dailyWindowStartedAt: number) {
  await database
    .prepare(
      `UPDATE recall_ai_global_quota
       SET daily_generation_count = daily_generation_count - 1
       WHERE scope = 'project'
         AND daily_window_started_at = ?
         AND daily_generation_count > 0`,
    )
    .bind(dailyWindowStartedAt)
    .run();
}
