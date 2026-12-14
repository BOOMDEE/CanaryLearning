import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOZE_PLACEHOLDER, parseClozeAiExercises } from './cloze-ai.ts';

const source = '光合作用是植物利用光能，将二氧化碳和水转化为有机物并释放氧气的过程。叶绿体是光合作用的重要场所。';

function response(exercises) {
  return { response: JSON.stringify({ exercises }) };
}

function validExercises() {
  const firstEvidence = '光合作用是植物利用光能，将二氧化碳和水转化为有机物并释放氧气的过程。';
  const secondEvidence = '叶绿体是光合作用的重要场所。';
  return [
    {
      sentence: firstEvidence.replace('光能', CLOZE_PLACEHOLDER),
      answer: '光能',
      evidence: firstEvidence,
    },
    {
      sentence: secondEvidence.replace('叶绿体', CLOZE_PLACEHOLDER),
      answer: '叶绿体',
      evidence: secondEvidence,
    },
  ];
}

test('accepts exact source-grounded cloze exercises', () => {
  const parsed = parseClozeAiExercises(response(validExercises()), source);
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.exercises.length, 2);
    assert.equal(parsed.exercises[0].sentence.includes(CLOZE_PLACEHOLDER), true);
  }
});

test('rejects unsupported answers and rewritten sentences', () => {
  const forged = validExercises();
  forged[0] = {
    sentence: '植物利用________进行光合作用。',
    answer: '太阳能',
    evidence: '光合作用是植物利用光能，将二氧化碳和水转化为有机物并释放氧气的过程。',
  };
  assert.deepEqual(parseClozeAiExercises(response(forged), source), {
    valid: false,
    reason: 'evidence-mismatch',
  });
});

test('rejects a sentence without exactly one blank', () => {
  const malformed = validExercises();
  malformed[0] = { ...malformed[0], sentence: '没有挖空的句子。' };
  assert.deepEqual(parseClozeAiExercises(response(malformed), source), {
    valid: false,
    reason: 'invalid-exercise-content',
  });
});

test('rejects duplicate exercises and wrong exercise counts', () => {
  const duplicates = validExercises();
  duplicates[1] = { ...duplicates[0] };
  assert.deepEqual(parseClozeAiExercises(response(duplicates), source), {
    valid: false,
    reason: 'duplicate-exercise',
  });
  assert.deepEqual(parseClozeAiExercises(response([validExercises()[0]]), source), {
    valid: false,
    reason: 'invalid-exercise-count',
  });
});
