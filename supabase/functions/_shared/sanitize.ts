/**
 * Input sanitization helpers preventing XSS/HTML injection and LLM prompt injection.
 */

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF]/g;
const HTML_TAG_REGEX = /<\/?[a-zA-Z!/?][^>]*>?/g;
const PROMPT_CONTROL_TOKENS_REGEX =
  /<\|[^|>]{1,120}\|>|\[\/?INST\]|<<\/?SYS>>|<\/?USER_STUDY_DATA(?:\s[^>]*)?>/gi;

/**
 * Strips control characters, zero-width evasion chars, and HTML tags (closed or
 * unclosed) while preserving benign math comparisons like "x < 5".
 */
export function sanitizePlainText(input: string, maxLength: number): string {
  return input
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(ZERO_WIDTH_REGEX, '')
    .replace(HTML_TAG_REGEX, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Sanitizes untrusted user notes/materials before passing them to an LLM and
 * wraps them in explicit untrusted-data boundaries to neutralize prompt injection.
 */
export function sanitizeForLlmPrompt(input: string, maxLength: number): string {
  const cleaned = sanitizePlainText(input, maxLength)
    .replace(PROMPT_CONTROL_TOKENS_REGEX, '')
    .replace(/```/g, "'''")
    .replace(/\bUSER_STUDY_DATA\b/gi, 'study_data');

  return `<USER_STUDY_DATA>\n${cleaned}\n</USER_STUDY_DATA>`;
}
