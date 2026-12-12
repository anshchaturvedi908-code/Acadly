import { getWellbeingEncryptionKey } from './env.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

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

export function detectCrisisKeywords(text?: string | null): boolean {
  if (!text) {
    return false;
  }
  return SEVERE_DISTRESS_PATTERNS.some((pattern) => pattern.test(text));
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

async function deriveAesKey(): Promise<CryptoKey> {
  const secret = getWellbeingEncryptionKey();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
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
  } catch {
    return null;
  }
}
