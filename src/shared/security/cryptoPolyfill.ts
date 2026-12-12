import * as Crypto from 'expo-crypto';

if (typeof globalThis.crypto === 'undefined') {
  (globalThis as Record<string, unknown>).crypto = {};
}

if (typeof globalThis.crypto.getRandomValues !== 'function') {
  globalThis.crypto.getRandomValues =
    Crypto.getRandomValues as unknown as typeof globalThis.crypto.getRandomValues;
}
