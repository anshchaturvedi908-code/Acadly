import assert from 'node:assert/strict';
import test from 'node:test';

import {
  extractWakeWordQuestion,
  splitTextForSpeech,
} from '../src/features/studyAI/utils/voiceTutor.ts';

test('extractWakeWordQuestion matches custom names and optional Hey greeting', () => {
  assert.deepEqual(
    extractWakeWordQuestion('Hey anti-gravity, explain gravity.', 'Anti-Gravity'),
    { matched: true, question: 'explain gravity.' },
  );
  assert.deepEqual(
    extractWakeWordQuestion('Anti Gravity, what is gravity?', 'Anti-Gravity'),
    { matched: true, question: 'what is gravity?' },
  );
  assert.deepEqual(
    extractWakeWordQuestion('ORBIT what is a black hole?', 'Orbit'),
    { matched: true, question: 'what is a black hole?' },
  );
  assert.deepEqual(
    extractWakeWordQuestion('Tutor (Lab), are you ready?', 'Tutor (Lab)'),
    { matched: true, question: 'are you ready?' },
  );
});

test('extractWakeWordQuestion recognizes a wake-only utterance and avoids substrings', () => {
  assert.deepEqual(extractWakeWordQuestion('Anti-Gravity', 'Anti-Gravity'), {
    matched: true,
    question: null,
  });
  assert.deepEqual(
    extractWakeWordQuestion('The word Anti-Gravity is in my notes.', 'Anti-Gravity'),
    { matched: false, question: null },
  );
  assert.deepEqual(extractWakeWordQuestion('Hey tutor, explain this.', ''), {
    matched: false,
    question: null,
  });
});

test('splitTextForSpeech keeps speech chunks within the platform limit', () => {
  const chunks = splitTextForSpeech('A short reply to speak aloud.', 10);
  assert.deepEqual(chunks, ['A short', 'reply to', 'speak', 'aloud.']);
  assert.ok(chunks.every((chunk) => chunk.length <= 10));
  assert.deepEqual(splitTextForSpeech('', 10), []);
});
