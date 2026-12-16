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

const keyQueues = new Map<string, Promise<unknown>>();

function serializeKeyOp<T>(key: string, task: () => Promise<T>): Promise<T> {
  const prev = keyQueues.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  const cleanup = next.finally(() => {
    if (keyQueues.get(key) === cleanup) {
      keyQueues.delete(key);
    }
  });
  keyQueues.set(key, cleanup);
  return next;
}

async function readChunkCount(key: string): Promise<number> {
  const rawCount = await SecureStore.getItemAsync(
    getCountKey(key),
    SECURE_STORE_OPTIONS,
  );
  if (!rawCount) {
    return 0;
  }
  const parsed = Number.parseInt(rawCount, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Mutex-serialized, atomic chunked SecureStore adapter for Supabase Auth sessions.
 *
 * iOS Keychain and Android EncryptedSharedPreferences enforce a ~2048-byte
 * limit per entry, which OAuth JWT payloads frequently exceed. New chunks are
 * written and committed before any stale excess chunks are cleaned up so a
 * write failure or concurrent token refresh never erases an active session.
 */
const memoryWebFallback = new Map<string, string>();

function readWebStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(key);
    }
  } catch {
    // Private browsing or blocked storage fallback
  }
  return memoryWebFallback.get(key) ?? null;
}

function writeWebStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
      return;
    }
  } catch {
    // Fall back to process-only memory map
  }
  memoryWebFallback.set(key, value);
}

function removeWebStorage(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
  memoryWebFallback.delete(key);
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return readWebStorage(key);
    }

    return serializeKeyOp(key, async () => {
      const chunkCount = await readChunkCount(key);
      if (chunkCount <= 0) {
        return SecureStore.getItemAsync(key, SECURE_STORE_OPTIONS);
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
    });
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      writeWebStorage(key, value);
      return;
    }

    return serializeKeyOp(key, async () => {
      const prevChunkCount = await readChunkCount(key);

      if (value.length <= CHUNK_SIZE) {
        // Write primary key before cleaning up any prior multi-chunk storage
        await SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS);
        if (prevChunkCount > 0) {
          await Promise.allSettled([
            SecureStore.deleteItemAsync(getCountKey(key), SECURE_STORE_OPTIONS),
            ...Array.from({ length: prevChunkCount }, (_, index) =>
              SecureStore.deleteItemAsync(
                getChunkKey(key, index),
                SECURE_STORE_OPTIONS,
              ),
            ),
          ]);
        }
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

      // Clean up legacy single-key entry and any shrinking excess tail chunks
      await SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS).catch(
        () => undefined,
      );
      if (prevChunkCount > chunks.length) {
        await Promise.allSettled(
          Array.from(
            { length: prevChunkCount - chunks.length },
            (_, offset) =>
              SecureStore.deleteItemAsync(
                getChunkKey(key, chunks.length + offset),
                SECURE_STORE_OPTIONS,
              ),
          ),
        );
      }
    });
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      removeWebStorage(key);
      return;
    }

    return serializeKeyOp(key, async () => {
      const chunkCount = await readChunkCount(key).catch(() => 0);
      const deletions: Array<Promise<void>> = [
        SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS),
        SecureStore.deleteItemAsync(getCountKey(key), SECURE_STORE_OPTIONS),
      ];
      for (let index = 0; index < chunkCount; index += 1) {
        deletions.push(
          SecureStore.deleteItemAsync(
            getChunkKey(key, index),
            SECURE_STORE_OPTIONS,
          ),
        );
      }
      // Best-effort remove EVERY fragment atomically so partial rejections never leave orphan chunks
      await Promise.allSettled(deletions);
    });
  },
};
