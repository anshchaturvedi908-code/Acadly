import * as FileSystem from 'expo-file-system';
import { Platform } from 'react-native';

import {
  type ProfileRow,
  type PublicProfile,
  supabase,
} from '@shared/api';
import {
  aiTutorNameSchema,
  isHttpsUrl,
  isValidUuid,
  profileUpdateSchema,
  type ProfileUpdateInput,
  redactErrorForUser,
  type StudyNiche,
} from '@shared/security';

const AVATAR_BUCKET = 'avatars';
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB (matches avatars bucket limit)

const AVATAR_MIME_MAP: Record<string, { contentType: string; ext: string }> = {
  'image/jpeg': { contentType: 'image/jpeg', ext: 'jpg' },
  'image/jpg': { contentType: 'image/jpeg', ext: 'jpg' },
  'image/png': { contentType: 'image/png', ext: 'png' },
  'image/webp': { contentType: 'image/webp', ext: 'webp' },
};

const AVATAR_EXT_MAP: Record<string, { contentType: string; ext: string }> = {
  jpg: { contentType: 'image/jpeg', ext: 'jpg' },
  jpeg: { contentType: 'image/jpeg', ext: 'jpg' },
  png: { contentType: 'image/png', ext: 'png' },
  webp: { contentType: 'image/webp', ext: 'webp' },
};

function createSafeAvatarError(message: string): Error & { isSafeUserMessage: true } {
  return Object.assign(new Error(message), { isSafeUserMessage: true as const });
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const binary = globalThis.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function detectFormatFromMagicBytes(
  bytes: Uint8Array,
): { contentType: string; ext: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return AVATAR_MIME_MAP['image/jpeg'] ?? null;
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return AVATAR_MIME_MAP['image/png'] ?? null;
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return AVATAR_MIME_MAP['image/webp'] ?? null;
  }
  return null;
}

function resolveAvatarImageFormat(
  fileUri: string,
  mimeType?: string,
): { contentType: string; ext: string } | null {
  const trimmedMime = mimeType?.split(';')[0]?.trim().toLowerCase();
  if (trimmedMime) {
    const match = AVATAR_MIME_MAP[trimmedMime];
    if (!match) {
      throw createSafeAvatarError(
        'Profile photo must be a JPEG, PNG, or WebP image.',
      );
    }
    return match;
  }

  const pathWithoutQuery = fileUri.split(/[?#]/)[0] ?? '';
  const dotIndex = pathWithoutQuery.lastIndexOf('.');
  const rawExt =
    dotIndex >= 0 ? pathWithoutQuery.slice(dotIndex + 1).toLowerCase() : '';
  if (rawExt) {
    const extMatch = AVATAR_EXT_MAP[rawExt];
    if (!extMatch) {
      throw createSafeAvatarError(
        'Profile photo must be a JPEG, PNG, or WebP image.',
      );
    }
    return extMatch;
  }

  return null;
}

async function readAvatarArrayBuffer(fileUri: string): Promise<ArrayBuffer> {
  if (Platform.OS !== 'web') {
    try {
      const base64 = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return base64ToArrayBuffer(base64);
    } catch {
      // Fall back to fetch().arrayBuffer() if URI is remote or blob-backed
    }
  }

  const response = await fetch(fileUri);
  if (!response.ok) {
    throw createSafeAvatarError('Selected photo could not be read.');
  }
  return response.arrayBuffer();
}

async function deleteAvatarFilesInFolder(
  userId: string,
  keepFileName?: string,
): Promise<void> {
  try {
    const { data: files, error } = await supabase.storage
      .from(AVATAR_BUCKET)
      .list(userId, { limit: 100 });

    if (error || !files || files.length === 0) {
      return;
    }

    const targets = files
      .map((entry) => entry.name)
      .filter((name) => Boolean(name) && name !== keepFileName)
      .map((name) => `${userId}/${name}`);

    if (targets.length > 0) {
      await supabase.storage.from(AVATAR_BUCKET).remove(targets);
    }
  } catch {
    // Best-effort cleanup of stale files
  }
}

async function updateStoredAvatarUrl(
  userId: string,
  avatarUrl: string | null,
): Promise<void> {
  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl })
    .eq('id', userId)
    .select('id')
    .maybeSingle();

  if (updateError) {
    throw updateError;
  }

  if (!updated) {
    const { error: insertError } = await supabase
      .from('profiles')
      .insert({ id: userId, avatar_url: avatarUrl });

    if (insertError) {
      throw insertError;
    }
  }
}

const MY_PROFILE_COLUMNS =
  'id, display_name, study_niche, avatar_url, created_at, updated_at' as const;

const PUBLIC_PROFILE_COLUMNS =
  'id, display_name, study_niche, avatar_url' as const;

export interface PublicProfilesPage {
  items: PublicProfile[];
  nextCursor: string | null;
}

export async function fetchMyProfile(userId: string): Promise<ProfileRow | null> {
  if (!isValidUuid(userId)) {
    return null;
  }

  const { data, error } = await supabase
    .rpc('get_my_profile')
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export async function upsertMyProfile(
  userId: string,
  input: ProfileUpdateInput,
): Promise<ProfileRow> {
  const parsed = profileUpdateSchema.parse(input);
  const payload: {
    id: string;
    display_name: string;
    study_niche: StudyNiche;
    avatar_url?: string | null;
    ai_tutor_name?: string;
  } = {
    id: userId,
    display_name: parsed.display_name,
    study_niche: parsed.study_niche,
  };
  if (parsed.avatar_url !== undefined) {
    payload.avatar_url = parsed.avatar_url;
  }
  if (parsed.ai_tutor_name !== undefined) {
    payload.ai_tutor_name = parsed.ai_tutor_name;
  }

  const { error } = await supabase
    .from('profiles')
    .upsert(payload, { onConflict: 'id' })
    .select(MY_PROFILE_COLUMNS)
    .single();

  if (error) {
    throw error;
  }

  const updated = await fetchMyProfile(userId);
  if (!updated) {
    throw new Error('Unable to load updated profile');
  }

  return updated;
}

export async function updateMyAiTutorName(
  userId: string,
  aiTutorName: string,
): Promise<ProfileRow> {
  const parsedName = aiTutorNameSchema.parse(aiTutorName);
  if (!isValidUuid(userId)) {
    throw new Error('Invalid user ID.');
  }

  const { data: updated, error } = await supabase
    .from('profiles')
    .update({ ai_tutor_name: parsedName })
    .eq('id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!updated) {
    throw new Error('Unable to update AI tutor name.');
  }

  const profile = await fetchMyProfile(userId);
  if (!profile) {
    throw new Error('Unable to load updated profile.');
  }

  return profile;
}

/**
 * Queries ONLY the non-PII `public_profiles` view for peer learner info.
 */
export async function fetchPublicProfile(
  userId: string,
): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('public_profiles')
    .select(PUBLIC_PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Validates, uploads, and activates a new profile photo (`<= 5 MB`, JPEG/PNG/WebP),
 * persists its HTTPS public URL onto `public.profiles`, and cleans up older files
 * inside `${userId}/`.
 */
export async function uploadProfileAvatar(
  userId: string,
  fileUri: string,
  mimeType?: string,
): Promise<string> {
  try {
    if (!isValidUuid(userId)) {
      throw createSafeAvatarError('Sign in again to upload a profile photo.');
    }

    const trimmedUri = fileUri.trim();
    if (!trimmedUri) {
      throw createSafeAvatarError('Select a valid image before uploading.');
    }

    const declaredFormat = resolveAvatarImageFormat(trimmedUri, mimeType);

    const fileInfo = await FileSystem.getInfoAsync(trimmedUri);
    if (!fileInfo.exists) {
      throw createSafeAvatarError(
        'Selected photo could not be found. Please pick another image.',
      );
    }
    if ('size' in fileInfo && typeof fileInfo.size === 'number') {
      if (fileInfo.size <= 0) {
        throw createSafeAvatarError('Selected photo is empty.');
      }
      if (fileInfo.size > MAX_AVATAR_BYTES) {
        throw createSafeAvatarError('Profile photo must be 5 MB or smaller.');
      }
    }

    const buffer = await readAvatarArrayBuffer(trimmedUri);
    if (buffer.byteLength <= 0) {
      throw createSafeAvatarError('Selected photo is empty.');
    }
    if (buffer.byteLength > MAX_AVATAR_BYTES) {
      throw createSafeAvatarError('Profile photo must be 5 MB or smaller.');
    }

    const resolvedFormat =
      declaredFormat ?? detectFormatFromMagicBytes(new Uint8Array(buffer));
    if (!resolvedFormat) {
      throw createSafeAvatarError(
        'Profile photo must be a JPEG, PNG, or WebP image.',
      );
    }

    const fileName = `avatar-${Date.now()}.${resolvedFormat.ext}`;
    const storagePath = `${userId}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(storagePath, buffer, {
        contentType: resolvedFormat.contentType,
        upsert: true,
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: urlData } = supabase.storage
      .from(AVATAR_BUCKET)
      .getPublicUrl(storagePath);

    const publicUrl = urlData?.publicUrl;
    if (!publicUrl || !isHttpsUrl(publicUrl)) {
      await supabase.storage
        .from(AVATAR_BUCKET)
        .remove([storagePath])
        .catch(() => undefined);
      throw createSafeAvatarError('Unable to generate a secure photo URL.');
    }

    try {
      await updateStoredAvatarUrl(userId, publicUrl);
    } catch (dbError) {
      await supabase.storage
        .from(AVATAR_BUCKET)
        .remove([storagePath])
        .catch(() => undefined);
      throw dbError;
    }

    await deleteAvatarFilesInFolder(userId, fileName);

    return publicUrl;
  } catch (err) {
    throw createSafeAvatarError(redactErrorForUser(err));
  }
}

/**
 * Clears `public.profiles.avatar_url` and best-effort deletes all avatar objects
 * stored under `avatars/${userId}/`.
 */
export async function removeProfileAvatar(userId: string): Promise<void> {
  try {
    if (!isValidUuid(userId)) {
      throw createSafeAvatarError('Sign in again to remove your profile photo.');
    }

    await updateStoredAvatarUrl(userId, null);
    await deleteAvatarFilesInFolder(userId);
  } catch (err) {
    throw createSafeAvatarError(redactErrorForUser(err));
  }
}

/**
 * Batched lookup to avoid N+1 queries when resolving peer/host profiles.
 * Backed by `idx_profiles_public_id_covering`.
 */
export async function fetchPublicProfilesByIds(
  userIds: string[],
): Promise<PublicProfile[]> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return [];
  }

  const chunkSize = 100;
  const results: PublicProfile[] = [];
  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from('public_profiles')
      .select(PUBLIC_PROFILE_COLUMNS)
      .in('id', chunk);

    if (error) {
      throw error;
    }
    if (data) {
      results.push(...data);
    }
  }

  return results;
}

/**
 * Keyset/cursor-paginated query over `public_profiles` (O(1) regardless of depth).
 * Backed by `idx_profiles_public_niche_covering` and `idx_profiles_public_id_covering`.
 */
export async function fetchPublicProfilesByNiche(
  niche?: StudyNiche,
  options: { afterId?: string | null; limit?: number } = {},
): Promise<PublicProfilesPage> {
  const safeLimit = Math.min(Math.max(options.limit ?? 25, 1), 50);

  let query = supabase
    .from('public_profiles')
    .select(PUBLIC_PROFILE_COLUMNS)
    .order('id', { ascending: true })
    .limit(safeLimit + 1);

  if (niche) {
    query = query.eq('study_niche', niche);
  }

  if (options.afterId) {
    query = query.gt('id', options.afterId);
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  const rows = data ?? [];
  const hasMore = rows.length > safeLimit;
  const items = hasMore ? rows.slice(0, safeLimit) : rows;
  const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

  return { items, nextCursor };
}
