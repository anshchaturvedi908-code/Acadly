/**
 * Input sanitization helpers preventing XSS/HTML injection and LLM prompt injection.
 */

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_TAG_REGEX = /<[^>]*>/g;
const PROMPT_CONTROL_TOKENS_REGEX = /<\|[^|>]{1,40}\|>/g;

/**
 * Strips control characters and HTML tags from untrusted plain text inputs
 * (chat messages, topic labels, reflection notes).
 */
export function sanitizePlainText(input: string, maxLength: number): string {
  return input
    .replace(CONTROL_CHARS_REGEX, '')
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
    .replace(/<\/?USER_STUDY_DATA>/gi, '');

  return `<USER_STUDY_DATA>\n${cleaned}\n</USER_STUDY_DATA>`;
}
