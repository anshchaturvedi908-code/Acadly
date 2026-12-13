import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  type ProfileRow,
  type PublicProfile,
  queryKeys,
} from '@shared/api';
import type { ProfileUpdateInput, StudyNiche } from '@shared/security';

import {
  fetchMyProfile,
  fetchPublicProfile,
  fetchPublicProfilesByIds,
  fetchPublicProfilesByNiche,
  upsertMyProfile,
} from '../api/profileApi';

export function useMyProfile(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.profiles.me(userId ?? ''),
    queryFn: () => fetchMyProfile(userId!),
    enabled: Boolean(userId),
  });
}

export function usePublicProfile(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.profiles.publicById(userId ?? ''),
    queryFn: () => fetchPublicProfile(userId!),
    enabled: Boolean(userId),
  });
}

export function usePublicProfilesByIds(userIds: string[]) {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  return useQuery({
    queryKey: queryKeys.profiles.publicBatch(uniqueIds),
    queryFn: () => fetchPublicProfilesByIds(uniqueIds),
    enabled: uniqueIds.length > 0,
  });
}

export function usePublicProfilesByNiche(niche?: StudyNiche, pageSize = 25) {
  return useInfiniteQuery({
    queryKey: queryKeys.profiles.publicByNiche(niche),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      fetchPublicProfilesByNiche(niche, {
        afterId: pageParam,
        limit: pageSize,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

interface UpdateProfileContext {
  previousMe: ProfileRow | null | undefined;
  previousPublic: PublicProfile | null | undefined;
}

/**
 * Optimistically updates the signed-in learner's profile cache and rolls back
 * automatically if the Supabase mutation fails (e.g., RLS or network failure).
 */
export function useUpdateProfile(userId: string) {
  const client = useQueryClient();

  return useMutation<ProfileRow, Error, ProfileUpdateInput, UpdateProfileContext>({
    mutationFn: (input) => upsertMyProfile(userId, input),
    onMutate: async (input) => {
      const meKey = queryKeys.profiles.me(userId);
      const publicKey = queryKeys.profiles.publicById(userId);

      await Promise.all([
        client.cancelQueries({ queryKey: meKey }),
        client.cancelQueries({ queryKey: publicKey }),
      ]);

      const previousMe = client.getQueryData<ProfileRow | null>(meKey);
      const previousPublic = client.getQueryData<PublicProfile | null>(publicKey);

      const nowIso = new Date().toISOString();
      const trimmedName = input.display_name.trim();
      const nextAvatar =
        input.avatar_url !== undefined
          ? input.avatar_url
          : (previousMe?.avatar_url ?? null);

      client.setQueryData<ProfileRow>(meKey, {
        id: userId,
        display_name: trimmedName,
        study_niche: input.study_niche,
        avatar_url: nextAvatar,
        created_at: previousMe?.created_at ?? nowIso,
        updated_at: nowIso,
      });

      client.setQueryData<PublicProfile>(publicKey, {
        id: userId,
        display_name: trimmedName,
        study_niche: input.study_niche,
        avatar_url: nextAvatar,
      });

      return { previousMe, previousPublic };
    },
    onError: (_err, _input, context) => {
      if (!context) {
        return;
      }
      client.setQueryData(queryKeys.profiles.me(userId), context.previousMe);
      client.setQueryData(
        queryKeys.profiles.publicById(userId),
        context.previousPublic,
      );
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.profiles.me(userId) });
      void client.invalidateQueries({
        queryKey: queryKeys.profiles.publicById(userId),
      });
      void client.invalidateQueries({
        queryKey: ['profiles', 'public', 'list'],
      });
    },
  });
}
