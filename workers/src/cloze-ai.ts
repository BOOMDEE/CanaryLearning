export const CLOZE_PLACEHOLDER = '________';
export const MIN_CLOZE_EXERCISES = 2;
export const MAX_CLOZE_EXERCISES = 8;

export interface ClozeAiExercise {
  sentence: string;
  answer: string;
  evidence: string;
}

export type ClozeAiParseResult =
  | { valid: true; exercises: ClozeAiExercise[] }
  | {
      valid: false;
      reason:
        | 'missing-response-text'
        | 'invalid-json'
        | 'invalid-exercise-structure'
        | 'invalid-exercise-count'
        | 'invalid-exercise-fields'
        | 'invalid-exercise-content'
        | 'evidence-mismatch'
        | 'duplicate-exercise';
    };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function responseText(result: unknown): string | null {
  if (!isObject(result)) return null;
  if (typeof result.response === 'string') return result.response;
  if (!Array.isArray(result.choices)) return null;
  const first = result.choices[0];
  if (!isObject(first) || !isObject(first.message)) return null;
  return typeof first.message.content === 'string' ? first.message.content : null;
}

function parseJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu);
  return JSON.parse(fenced?.[1] ?? trimmed) as unknown;
}

function collapseWhitespace(value: string): string {
  return value.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

function evidenceMatchesSource(sourceText: string, evidence: string): boolean {
  return collapseWhitespace(sourceText).includes(collapseWhitespace(evidence));
}

export function parseClozeAiExercises(result: unknown, sourceText: string): ClozeAiParseResult {
  const text = responseText(result);
  if (text === null) return { valid: false, reason: 'missing-response-text' };

  let decoded: unknown;
  try {
    decoded = parseJson(text);
  } catch {
    return { valid: false, reason: 'invalid-json' };
  }
  if (!isObject(decoded) || !Array.isArray(decoded.exercises)) {
    return { valid: false, reason: 'invalid-exercise-structure' };
  }
  if (decoded.exercises.length < MIN_CLOZE_EXERCISES || decoded.exercises.length > MAX_CLOZE_EXERCISES) {
    return { valid: false, reason: 'invalid-exercise-count' };
  }

  const exercises: ClozeAiExercise[] = [];
  const seenSentences = new Set<string>();
  for (const item of decoded.exercises) {
    if (
      !isObject(item) ||
      typeof item.sentence !== 'string' ||
      typeof item.answer !== 'string' ||
      typeof item.evidence !== 'string'
    ) {
      return { valid: false, reason: 'invalid-exercise-fields' };
    }

    const sentence = item.sentence.trim();
    const answer = item.answer.trim();
    const evidence = item.evidence.trim();
    const placeholders = sentence.match(/_{4,}/gu) ?? [];
    if (
      sentence.length < 8 ||
      sentence.length > 240 ||
      answer.length < 1 ||
      answer.length > 80 ||
      evidence.length < 8 ||
      evidence.length > 240 ||
      placeholders.length !== 1
    ) {
      return { valid: false, reason: 'invalid-exercise-content' };
    }
    if (!evidenceMatchesSource(sourceText, evidence)) {
      return { valid: false, reason: 'evidence-mismatch' };
    }
    if (!evidence.includes(answer)) {
      return { valid: false, reason: 'evidence-mismatch' };
    }
    const expectedSentence = evidence.replace(answer, CLOZE_PLACEHOLDER);
    if (collapseWhitespace(sentence.replace(/_{4,}/u, CLOZE_PLACEHOLDER)) !== collapseWhitespace(expectedSentence)) {
      return { valid: false, reason: 'evidence-mismatch' };
    }

    const normalized = collapseWhitespace(sentence).toLowerCase();
    if (seenSentences.has(normalized)) return { valid: false, reason: 'duplicate-exercise' };
    seenSentences.add(normalized);
    exercises.push({ sentence: sentence.replace(/_{4,}/u, CLOZE_PLACEHOLDER), answer, evidence });
  }
  return { valid: true, exercises };
}

export function clozeAiOutputFailureMessage(reason: Extract<ClozeAiParseResult, { valid: false }>['reason']): string {
  if (reason === 'evidence-mismatch') {
    return 'AI 返回的题干、答案或原文依据无法严格核对；草稿未保存，请补充完整、连贯的提纲后再试。';
  }
  if (reason === 'invalid-exercise-count') {
    return 'AI 未能生成 2–8 道可用填空题；草稿未保存，可提供更完整的提纲后再试。';
  }
  return 'AI 返回的填空练习未通过格式或完整性检查；草稿未保存，请稍后重试。';
}
