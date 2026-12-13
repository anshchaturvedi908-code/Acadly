import { getWellbeingEncryptionKey } from './env.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const SEVERE_DISTRESS_PATTERNS: readonly RegExp[] = [
  /\bsuicid(e|al)\b/i,
  /\b(kms|kys)\b/i,
  /\bkill\s+(myself|me)\b/i,
  /\b(end|ending)\s+(my\s+life|it\s+all)\b/i,
  /\btake\s+my\s+own\s+life\b/i,
  /\b((want|don'?t\s+want|do\s+not\s+want)\s+to|wanna)\s+(die|live)\b/i,
  /\b(wish|wishing)\s+i\s+(was|were)\s+dead\b/i,
  /\bbetter\s+off\s+dead\b/i,
  /\bself[- ]?harm(ing)?\b/i,
  /\b(hurt|cut|hang)\s+myself\b/i,
  /\boverdos(e|ing)\b/i,
  /\b(not\s+worth|no\s+point\s+in)\s+living\b/i,
  /\bno\s+reason\s+to\s+live\b/i,
  /\bcan'?t\s+go\s+on\b/i,
];

function normalizeCrisisText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectCrisisKeywords(text?: string | null): boolean {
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

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

let cachedSecret: string | null = null;
let cachedAesKey: CryptoKey | null = null;

async function deriveAesKey(): Promise<CryptoKey> {
  const secret = getWellbeingEncryptionKey();
  if (cachedAesKey && cachedSecret === secret) {
    return cachedAesKey;
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  const key = await crypto.subtle.importKey(
    'raw',
    digest,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
  cachedSecret = secret;
  cachedAesKey = key;
  return key;
}

export async function encryptWellbeingText(
  plaintext: string | null | undefined,
  userId: string,
): Promise<string | null> {
  const trimmed = plaintext?.trim();
  if (!trimmed) {
    return null;
  }

  const key = await deriveAesKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = encoder.encode(userId);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    key,
    encoder.encode(trimmed),
  );

  return `v1:${toBase64(iv)}:${toBase64(new Uint8Array(cipherBuffer))}`;
}

export async function decryptWellbeingText(
  ciphertext: string | null | undefined,
  userId: string,
): Promise<string | null> {
  if (!ciphertext || !ciphertext.startsWith('v1:')) {
    return null;
  }

  const parts = ciphertext.split(':');
  if (parts.length !== 3) {
    return null;
  }

  try {
    const key = await deriveAesKey();
    const iv = fromBase64(parts[1]);
    const data = fromBase64(parts[2]);
    const aad = encoder.encode(userId);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: aad },
      key,
      data,
    );
    return decoder.decode(plainBuffer);
  } catch (err) {
    console.error(
      '[wellbeingCrypto] decryption failed:',
      err instanceof Error ? err.message : 'unknown',
    );
    return null;
  }
}
