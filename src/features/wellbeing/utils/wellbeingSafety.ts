const SEVERE_DISTRESS_PATTERNS: readonly RegExp[] = [
  /\bsuicid(e|al)\b/i,
  /\b(kms|kys)\b/i,
  /\bkill\s+(myself|me)\b/i,
  /\b(end|ending)\s+(my\s+life|it\s+all)\b/i,
  /\btake\s+my\s+own\s+life\b/i,
  /\b((want|wishing)\s+to|wanna)\s+die\b/i,
  /\b(don'?t|do\s+not)\s+want\s+to\s+live\b/i,
  /\b(wish|wishing)\s+i\s+(was|were)\s+dead\b/i,
  /\bbetter\s+off\s+dead\b/i,
  /\bself[- ]?harm(ing)?\b/i,
  /\b(hurt|cut|hang)\s+myself\b/i,
  /\boverdos(e|ing)\b/i,
  /\b(not\s+worth|no\s+point\s+in)\s+living\b/i,
  /\bno\s+reason\s+to\s+live\b/i,
  /\bcan'?t\s+go\s+on\b/i,
];

export const CRISIS_HELPLINES = {
  primaryIndia: {
    name: 'Tele-MANAS (India 24/7 Toll-Free)',
    number: '14416',
    telUri: 'tel:14416',
  },
  secondaryIndia: {
    name: 'Kiran Mental Health Helpline',
    number: '1800-599-0019',
    telUri: 'tel:18005990019',
  },
} as const;

export const WELLBEING_DISCLAIMER =
  'This Wellbeing & Stress Screening is an informational wellness summary and is NOT a medical diagnosis or a substitute for professional mental health care.';

function normalizeCrisisText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectClientCrisisKeywords(text?: string | null): boolean {
  if (!text) {
    return false;
  }
  const normalized = normalizeCrisisText(text);
  const tagSeparatedRemoved = normalizeCrisisText(
    text.replace(/<\/?[a-zA-Z!/?][^>]*>?/g, ' ').replace(/[<>]/g, ' '),
  );
  return (
    SEVERE_DISTRESS_PATTERNS.some((pattern) => pattern.test(normalized)) ||
    SEVERE_DISTRESS_PATTERNS.some((pattern) => pattern.test(tagSeparatedRemoved))
  );
}

export function getLocalCalendarDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getAdaptiveFollowUpQuestion(metrics: {
  moodScore: number;
  sleepHours: number;
  stressLevel: number;
  energyLevel: number;
}): { question: string; lowLabel: string; highLabel: string } {
  if (metrics.sleepHours < 6) {
    return {
      question:
        'How restful did your sleep feel despite shorter hours? (1 = Exhausted, 5 = Rested)',
      lowLabel: 'Exhausted',
      highLabel: 'Rested',
    };
  }
  if (metrics.stressLevel >= 4) {
    return {
      question:
        'How manageable do your upcoming study deadlines feel right now? (1 = Overwhelming, 5 = Manageable)',
      lowLabel: 'Overwhelming',
      highLabel: 'Manageable',
    };
  }
  if (metrics.moodScore <= 2 || metrics.energyLevel <= 2) {
    return {
      question:
        'How supported or connected did you feel today? (1 = Isolated, 5 = Supported)',
      lowLabel: 'Isolated',
      highLabel: 'Supported',
    };
  }
  return {
    question:
      'How satisfied do you feel with your study-life balance today? (1 = Unbalanced, 5 = Balanced)',
    lowLabel: 'Unbalanced',
    highLabel: 'Balanced',
  };
}
