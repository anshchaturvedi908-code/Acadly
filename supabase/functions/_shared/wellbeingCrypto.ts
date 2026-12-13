import {
  getPreviousWellbeingEncryptionKey,
  getWellbeingEncryptionKey,
} from './env.ts';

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

const v1KeyCache = new Map<string, CryptoKey>();
const v2BaseKeyCache = new Map<string, CryptoKey>();

async function deriveLegacyV1Key(secret: string): Promise<CryptoKey> {
  const cached = v1KeyCache.get(secret);
  if (cached) {
    return cached;
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  const key = await crypto.subtle.importKey(
    'raw',
    digest,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );
  v1KeyCache.set(secret, key);
  return key;
}

async function deriveHkdfV2Key(
  secret: string,
  salt: Uint8Array,
  userId: string,
  usage: 'encrypt' | 'decrypt',
): Promise<CryptoKey> {
  let baseKey = v2BaseKeyCache.get(secret);
  if (!baseKey) {
    baseKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      'HKDF',
      false,
      ['deriveKey'],
    );
    v2BaseKeyCache.set(secret, baseKey);
  }

  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt,
      info: encoder.encode(`studysync-wellbeing-v2:${userId}`),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

export async function encryptWellbeingText(
  plaintext: string | null | undefined,
  userId: string,
): Promise<string | null> {
  const trimmed = plaintext?.trim();
  if (!trimmed) {
    return null;
  }

  const secret = getWellbeingEncryptionKey();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveHkdfV2Key(secret, salt, userId, 'encrypt');
  const aad = encoder.encode(userId);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    key,
    encoder.encode(trimmed),
  );

  return `v2:${toBase64(salt)}:${toBase64(iv)}:${toBase64(new Uint8Array(cipherBuffer))}`;
}

async function tryDecryptWithSecret(
  ciphertext: string,
  userId: string,
  secret: string,
): Promise<string> {
  const aad = encoder.encode(userId);

  if (ciphertext.startsWith('v2:')) {
    const parts = ciphertext.split(':');
    if (parts.length !== 4) {
      throw new Error('Malformed v2 ciphertext');
    }
    const salt = fromBase64(parts[1]);
    const iv = fromBase64(parts[2]);
    const data = fromBase64(parts[3]);
    const key = await deriveHkdfV2Key(secret, salt, userId, 'decrypt');
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: aad },
      key,
      data,
    );
    return decoder.decode(plainBuffer);
  }

  if (ciphertext.startsWith('v1:')) {
    const parts = ciphertext.split(':');
    if (parts.length !== 3) {
      throw new Error('Malformed v1 ciphertext');
    }
    const iv = fromBase64(parts[1]);
    const data = fromBase64(parts[2]);
    const key = await deriveLegacyV1Key(secret);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: aad },
      key,
      data,
    );
    return decoder.decode(plainBuffer);
  }

  throw new Error('Unsupported ciphertext version');
}

export async function decryptWellbeingText(
  ciphertext: string | null | undefined,
  userId: string,
): Promise<string | null> {
  if (!ciphertext || (!ciphertext.startsWith('v2:') && !ciphertext.startsWith('v1:'))) {
    return null;
  }

  const primarySecret = getWellbeingEncryptionKey();
  try {
    return await tryDecryptWithSecret(ciphertext, userId, primarySecret);
  } catch (primaryErr) {
    const prevSecret = getPreviousWellbeingEncryptionKey();
    if (prevSecret && prevSecret !== primarySecret) {
      try {
        return await tryDecryptWithSecret(ciphertext, userId, prevSecret);
      } catch {
        // Fall through to unified error log below
      }
    }
    console.error(
      '[wellbeingCrypto] decryption failed:',
      primaryErr instanceof Error ? primaryErr.message : 'unknown',
    );
    return null;
  }
}
