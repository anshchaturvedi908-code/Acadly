export interface WakeWordMatch {
  matched: boolean;
  question: string | null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractWakeWordQuestion(
  transcript: string,
  wakeWord: string,
): WakeWordMatch {
  const normalizedWakeWord = wakeWord.trim().replace(/\s+/g, ' ');
  if (!normalizedWakeWord) {
    return { matched: false, question: null };
  }

  const wakeWordPattern = normalizedWakeWord
    .split(/[\s\p{Pd}]+/u)
    .map(escapeRegExp)
    .join('[\\s\\p{Pd}]+');
  const matcher = new RegExp(
    `^\\s*(?:hey[\\s,]+)?${wakeWordPattern}(?=$|[\\s\\p{P}])`,
    'iu',
  );
  const match = matcher.exec(transcript);
  if (!match) {
    return { matched: false, question: null };
  }

  const question = transcript
    .slice(match.index + match[0].length)
    .replace(/^[\s\p{P}]+/u, '')
    .trim();

  return {
    matched: true,
    question: question || null,
  };
}

export function splitTextForSpeech(text: string, maxLength: number): string[] {
  const normalizedText = text.trim().replace(/\s+/g, ' ');
  if (!normalizedText) {
    return [];
  }

  const limit =
    Number.isFinite(maxLength) && maxLength > 0
      ? Math.max(1, Math.floor(maxLength))
      : 4000;
  const chunks: string[] = [];
  let current = '';

  for (const word of normalizedText.split(' ')) {
    if (word.length > limit) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      let wordChunk = '';
      for (const character of Array.from(word)) {
        if (wordChunk.length + character.length > limit && wordChunk) {
          chunks.push(wordChunk);
          wordChunk = character;
        } else {
          wordChunk += character;
        }
      }
      if (wordChunk) {
        chunks.push(wordChunk);
      }
      continue;
    }

    const next = current ? `${current} ${word}` : word;
    if (next.length > limit && current) {
      chunks.push(current);
      current = word;
    } else {
      current = next;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}
