/// <reference types="@cloudflare/workers-types" />

export const RECALL_AI_MODEL = '@cf/zai-org/glm-4.7-flash';
export const RECALL_AI_LLAMA_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const RECALL_AI_MIN_TEMPERATURE = 0;
export const RECALL_AI_MAX_TEMPERATURE = 1;
export const RECALL_AI_MIN_OUTPUT_TOKENS = 100;
export const RECALL_AI_MAX_OUTPUT_TOKENS = 900;
export const RECALL_AI_DEFAULT_TEMPERATURE = 0.2;
export const RECALL_AI_DEFAULT_OUTPUT_TOKENS = 900;
export const MIN_RECALL_SOURCE_LENGTH = 80;
export const MAX_RECALL_SOURCE_LENGTH = 4_000;
export const MAX_RECALL_AI_REQUEST_BYTES = 20 * 1024;
export const MAX_RECALL_AI_DRAFTS = 5;
export const RECALL_AI_USER_DAILY_LIMIT = 5;
export const RECALL_AI_PROJECT_DAILY_LIMIT = 50;
export const RECALL_AI_DAY_MS = 24 * 60 * 60 * 1000;

export type RecallAiModel = typeof RECALL_AI_MODEL | typeof RECALL_AI_LLAMA_MODEL;

export interface RecallAiSettings {
  model: RecallAiModel;
  temperature: number;
  outputTokens: number;
}

export const DEFAULT_RECALL_AI_SETTINGS: RecallAiSettings = {
  model: RECALL_AI_MODEL,
  temperature: RECALL_AI_DEFAULT_TEMPERATURE,
  outputTokens: RECALL_AI_DEFAULT_OUTPUT_TOKENS,
};

export const RECALL_AI_MODEL_CHOICES = [
  {
    id: RECALL_AI_MODEL,
    label: 'GLM-4.7 Flash',
    outputParameter: 'max_completion_tokens' as const,
    maxOutputTokens: RECALL_AI_MAX_OUTPUT_TOKENS,
    pricingNotice: '默认、较低成本选项；价格以 Cloudflare 官方页面为准。',
  },
  {
    id: RECALL_AI_LLAMA_MODEL,
    label: 'Llama 3.3 70B Instruct FP8 Fast',
    outputParameter: 'max_tokens' as const,
    maxOutputTokens: RECALL_AI_MAX_OUTPUT_TOKENS,
    pricingNotice: '明确选择后启用；通常明显高于 GLM，价格以 Cloudflare 官方页面为准。',
  },
] as const;

export function parseRecallAiSettings(value: unknown): RecallAiSettings | null {
  if (value === undefined) return { ...DEFAULT_RECALL_AI_SETTINGS };
  if (!isObject(value)) return null;
  const model = value.model;
  const temperature = value.temperature;
  const outputTokens = value.outputTokens;
  if (
    (model !== RECALL_AI_MODEL && model !== RECALL_AI_LLAMA_MODEL) ||
    typeof temperature !== 'number' ||
    !Number.isFinite(temperature) ||
    temperature < RECALL_AI_MIN_TEMPERATURE ||
    temperature > RECALL_AI_MAX_TEMPERATURE ||
    typeof outputTokens !== 'number' ||
    !Number.isSafeInteger(outputTokens) ||
    outputTokens < RECALL_AI_MIN_OUTPUT_TOKENS ||
    outputTokens > RECALL_AI_MAX_OUTPUT_TOKENS
  ) {
    return null;
  }
  return { model, temperature, outputTokens };
}

export function recallAiModelChoice(model: RecallAiModel) {
  return RECALL_AI_MODEL_CHOICES.find((choice) => choice.id === model)!;
}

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

export type RecallAiDraftParseFailureReason =
  | 'missing-response-text'
  | 'invalid-json'
  | 'invalid-draft-structure'
  | 'invalid-card-count'
  | 'invalid-card-fields'
  | 'invalid-card-content'
  | 'evidence-mismatch'
  | 'duplicate-question';

export type RecallAiDraftParseResult =
  | { valid: true; drafts: RecallAiDraft[] }
  | { valid: false; reason: RecallAiDraftParseFailureReason };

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

function evidenceMatchesSource(sourceText: string, evidence: string): boolean {
  const normalizedSource = sourceText.normalize('NFC');
  const normalizedEvidence = evidence.normalize('NFC');
  const collapseWhitespace = (value: string) => value.replace(/\s+/gu, ' ').trim();

  if (collapseWhitespace(normalizedSource).includes(collapseWhitespace(normalizedEvidence))) {
    return true;
  }

  // Models may omit a pasted line break when copying a quote. Ignore only line-break
  // characters in this fallback; words, punctuation, and horizontal spaces stay exact.
  const sourceWithoutLineBreaks = normalizedSource.replace(/[\r\n\u2028\u2029]/gu, '');
  const evidenceWithoutLineBreaks = normalizedEvidence.replace(/[\r\n\u2028\u2029]/gu, '');
  return sourceWithoutLineBreaks.includes(evidenceWithoutLineBreaks);
}

export function parseRecallAiDrafts(result: unknown, sourceText: string): RecallAiDraftParseResult {
  const responseText = modelResponseText(result);
  if (responseText === null) return { valid: false, reason: 'missing-response-text' };

  let decoded: unknown;
  try {
    decoded = parseJsonResponse(responseText);
  } catch {
    return { valid: false, reason: 'invalid-json' };
  }
  if (!isObject(decoded) || !Array.isArray(decoded.cards)) {
    return { valid: false, reason: 'invalid-draft-structure' };
  }
  if (decoded.cards.length < 2 || decoded.cards.length > MAX_RECALL_AI_DRAFTS) {
    return { valid: false, reason: 'invalid-card-count' };
  }

  const drafts: RecallAiDraft[] = [];
  const seenQuestions = new Set<string>();
  for (const entry of decoded.cards) {
    if (
      !isObject(entry) ||
      typeof entry.question !== 'string' ||
      typeof entry.answer !== 'string' ||
      typeof entry.evidence !== 'string'
    ) {
      return { valid: false, reason: 'invalid-card-fields' };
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
      evidence.length > 180
    ) {
      return { valid: false, reason: 'invalid-card-content' };
    }
    if (!evidenceMatchesSource(sourceText, evidence)) {
      return { valid: false, reason: 'evidence-mismatch' };
    }
    if (seenQuestions.has(normalizedQuestion)) {
      return { valid: false, reason: 'duplicate-question' };
    }

    seenQuestions.add(normalizedQuestion);
    drafts.push({ question, answer, evidence });
  }
  return { valid: true, drafts };
}

export function recallAiOutputFailureMessage(reason: RecallAiDraftParseFailureReason): string {
  switch (reason) {
    case 'evidence-mismatch':
      return 'AI 返回的原文依据无法在材料中核对；草稿未保存，本次生成已计入每日用量。请换用更完整、连贯的文本后再试。';
    case 'invalid-card-count':
      return 'AI 未能生成 2–5 道符合要求的题目；草稿未保存，本次生成已计入每日用量。可提供更完整的材料后再试。';
    case 'invalid-json':
    case 'missing-response-text':
      return 'AI 返回内容格式无法读取；草稿未保存，本次生成已计入每日用量。请稍后重试。';
    default:
      return 'AI 返回的题目未通过格式或完整性检查；草稿未保存，本次生成已计入每日用量。请稍后重试。';
  }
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
