import type { ClozeAiExerciseDraft } from '../auth/auth-api';

export const MIN_OUTLINE_CHARACTERS = 80;
export const MAX_OUTLINE_CHARACTERS = 4_000;
export const MAX_OUTLINE_UPLOAD_BYTES = 20 * 1024;
export const CLOZE_PLACEHOLDER = '________';

function collapseWhitespace(value: string): string {
  return value.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

export function normalizeOutlineTitle(filename: string): string {
  const basename = filename.split(/[\\/]/u).pop() ?? '';
  const withoutExtension = basename.replace(/\.(txt|md|markdown)$/iu, '').trim();
  const safe = withoutExtension.replace(/[\u0000-\u001f\u007f]/gu, '').slice(0, 120);
  return safe || '我的学习提纲';
}

export function validateOutlineText(value: string): string | null {
  const normalized = value.trim();
  if (normalized.length < MIN_OUTLINE_CHARACTERS) {
    return `提纲至少需要 ${MIN_OUTLINE_CHARACTERS} 个字符，请补充足够的上下文。`;
  }
  if (normalized.length > MAX_OUTLINE_CHARACTERS) {
    return `提纲最多 ${MAX_OUTLINE_CHARACTERS} 个字符；请分成较小的学习单元。`;
  }
  return null;
}

export type ClozeDraftValidation =
  | { valid: true; exercises: ClozeAiExerciseDraft[] }
  | { valid: false; message: string };

export function validateClozeDrafts(value: unknown, sourceText: string): ClozeDraftValidation {
  if (!Array.isArray(value) || value.length < 2 || value.length > 8) {
    return { valid: false, message: '返回的填空练习数量无效，请重新生成。' };
  }
  const source = collapseWhitespace(sourceText);
  const exercises: ClozeAiExerciseDraft[] = [];
  const seen = new Set<string>();

  for (const item of value) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return { valid: false, message: '返回的练习格式无效，尚未保存。' };
    }
    const record = item as Record<string, unknown>;
    if (
      typeof record.sentence !== 'string' ||
      typeof record.answer !== 'string' ||
      typeof record.evidence !== 'string'
    ) {
      return { valid: false, message: '返回的练习内容不完整，尚未保存。' };
    }
    const sentence = record.sentence.trim();
    const answer = record.answer.trim();
    const evidence = record.evidence.trim();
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
      return { valid: false, message: '返回的填空题未通过格式检查，尚未保存。' };
    }
    const normalizedEvidence = collapseWhitespace(evidence);
    if (
      !source.includes(normalizedEvidence) ||
      !evidence.includes(answer) ||
      collapseWhitespace(sentence.replace(/_{4,}/u, CLOZE_PLACEHOLDER)) !==
        collapseWhitespace(evidence.replace(answer, CLOZE_PLACEHOLDER))
    ) {
      return { valid: false, message: '题干或答案无法在上传的提纲中逐字核对，草稿尚未保存。' };
    }
    const normalizedSentence = collapseWhitespace(sentence).toLowerCase();
    if (seen.has(normalizedSentence)) {
      return { valid: false, message: '返回了重复练习，草稿尚未保存。' };
    }
    seen.add(normalizedSentence);
    exercises.push({ sentence: sentence.replace(/_{4,}/u, CLOZE_PLACEHOLDER), answer, evidence });
  }

  return { valid: true, exercises };
}

export function toRecallQuestion(exercise: ClozeAiExerciseDraft): string {
  return `填空：${exercise.sentence}`;
}

export function toRecallAnswer(exercise: ClozeAiExerciseDraft): string {
  return `参考答案：${exercise.answer}\n\n原文依据：「${exercise.evidence}」`;
}
