const SEVERE_DISTRESS_PATTERNS: readonly RegExp[] = [
  /\bsuicid(e|al)\b/i,
  /\bkill\s+myself\b/i,
  /\bend\s+my\s+life\b/i,
  /\bwant\s+to\s+die\b/i,
  /\bself[- ]?harm\b/i,
  /\bhurt\s+myself\b/i,
  /\bnot\s+worth\s+living\b/i,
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

export function detectClientCrisisKeywords(text?: string | null): boolean {
  if (!text) {
    return false;
  }
  return SEVERE_DISTRESS_PATTERNS.some((pattern) => pattern.test(text));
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
