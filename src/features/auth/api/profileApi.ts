import {
  type ProfileRow,
  type PublicProfile,
  supabase,
} from '@shared/api';
import {
  profileUpdateSchema,
  type ProfileUpdateInput,
  type StudyNiche,
} from '@shared/security';

const MY_PROFILE_COLUMNS =
  'id, display_name, study_niche, avatar_url, created_at, updated_at' as const;

const PUBLIC_PROFILE_COLUMNS =
  'id, display_name, study_niche, avatar_url' as const;

export interface PublicProfilesPage {
  items: PublicProfile[];
  nextCursor: string | null;
}

export async function fetchMyProfile(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(MY_PROFILE_COLUMNS)
    .eq('id', userId)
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

  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        display_name: parsed.display_name,
        study_niche: parsed.study_niche,
        avatar_url: parsed.avatar_url ?? null,
      },
      { onConflict: 'id' },
    )
    .select(MY_PROFILE_COLUMNS)
    .single();

  if (error) {
    throw error;
  }

  return data;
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
