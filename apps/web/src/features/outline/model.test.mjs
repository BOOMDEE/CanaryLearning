import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLOZE_PLACEHOLDER,
  MAX_OUTLINE_CHARACTERS,
  MIN_OUTLINE_CHARACTERS,
  normalizeOutlineTitle,
  toRecallAnswer,
  toRecallQuestion,
  validateClozeDrafts,
  validateOutlineText,
} from './model.ts';

const source = '光合作用是植物利用光能，将二氧化碳和水转化为有机物并释放氧气的过程。叶绿体是光合作用的重要场所。';
const exercises = [
  {
    sentence: '光合作用是植物利用________，将二氧化碳和水转化为有机物并释放氧气的过程。',
    answer: '光能',
    evidence: '光合作用是植物利用光能，将二氧化碳和水转化为有机物并释放氧气的过程。',
  },
  {
    sentence: '________是光合作用的重要场所。',
    answer: '叶绿体',
    evidence: '叶绿体是光合作用的重要场所。',
  },
];

test('normalizes uploaded filenames without preserving directory paths or extensions', () => {
  assert.equal(normalizeOutlineTitle('../private/植物学提纲.md'), '植物学提纲');
  assert.equal(normalizeOutlineTitle('   '), '我的学习提纲');
});

test('enforces source length boundaries', () => {
  assert.match(validateOutlineText('短提纲') ?? '', /至少/u);
  assert.equal(validateOutlineText('中'.repeat(MIN_OUTLINE_CHARACTERS)), null);
  assert.match(validateOutlineText('中'.repeat(MAX_OUTLINE_CHARACTERS + 1)) ?? '', /最多/u);
});

test('accepts exact cloze exercises and rejects unsupported content', () => {
  const parsed = validateClozeDrafts(exercises, source);
  assert.equal(parsed.valid, true);
  assert.equal(CLOZE_PLACEHOLDER, '________');
  const forged = [{ ...exercises[0], answer: '太阳能' }, exercises[1]];
  assert.deepEqual(validateClozeDrafts(forged, source), {
    valid: false,
    message: '题干或答案无法在上传的提纲中逐字核对，草稿尚未保存。',
  });
});

test('converts previewed cloze exercises into readable Recall cards', () => {
  assert.equal(toRecallQuestion(exercises[0]), `填空：${exercises[0].sentence}`);
  assert.match(toRecallAnswer(exercises[0]), /参考答案：光能/u);
  assert.match(toRecallAnswer(exercises[0]), /原文依据/u);
});
