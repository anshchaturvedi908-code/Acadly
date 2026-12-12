import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CHUNK_SIZE = 1800;
const CHUNK_COUNT_SUFFIX = '__chunks';

function getChunkKey(key: string, index: number): string {
  return `${key}__chunk_${index}`;
}

function getCountKey(key: string): string {
  return `${key}${CHUNK_COUNT_SUFFIX}`;
}

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/**
 * Chunked SecureStore adapter for Supabase Auth sessions.
 *
 * iOS Keychain and Android EncryptedSharedPreferences enforce a ~2048-byte
 * limit per entry, which OAuth JWT payloads frequently exceed. Splitting large
 * values into deterministic chunks keeps all session tokens encrypted at rest.
 */
export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        return window.sessionStorage.getItem(key);
      }
      return null;
    }

    const rawCount = await SecureStore.getItemAsync(
      getCountKey(key),
      SECURE_STORE_OPTIONS,
    );

    if (!rawCount) {
      return SecureStore.getItemAsync(key, SECURE_STORE_OPTIONS);
    }

    const chunkCount = Number.parseInt(rawCount, 10);
    if (!Number.isFinite(chunkCount) || chunkCount <= 0) {
      return null;
    }

    const chunks = await Promise.all(
      Array.from({ length: chunkCount }, (_, index) =>
        SecureStore.getItemAsync(getChunkKey(key, index), SECURE_STORE_OPTIONS),
      ),
    );

    if (chunks.some((chunk) => chunk === null)) {
      return null;
    }

    return chunks.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(key, value);
      }
      return;
    }

    await this.removeItem(key);

    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS);
      return;
    }

    const chunks: string[] = [];
    for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
      chunks.push(value.slice(offset, offset + CHUNK_SIZE));
    }

    await Promise.all(
      chunks.map((chunk, index) =>
        SecureStore.setItemAsync(
          getChunkKey(key, index),
          chunk,
          SECURE_STORE_OPTIONS,
        ),
      ),
    );
    await SecureStore.setItemAsync(
      getCountKey(key),
      String(chunks.length),
      SECURE_STORE_OPTIONS,
    );
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(key);
      }
      return;
    }

    const rawCount = await SecureStore.getItemAsync(
      getCountKey(key),
      SECURE_STORE_OPTIONS,
    );

    await SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS);

    if (rawCount) {
      const chunkCount = Number.parseInt(rawCount, 10);
      if (Number.isFinite(chunkCount) && chunkCount > 0) {
        await Promise.all(
          Array.from({ length: chunkCount }, (_, index) =>
            SecureStore.deleteItemAsync(
              getChunkKey(key, index),
              SECURE_STORE_OPTIONS,
            ),
          ),
        );
      }
      await SecureStore.deleteItemAsync(getCountKey(key), SECURE_STORE_OPTIONS);
    }
  },
};
