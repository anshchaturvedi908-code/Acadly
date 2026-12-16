import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  type ProfileRow,
  type PublicProfile,
} from '@shared/api';
import { queryKeys } from '@shared/api/queryKeys';
import {
  isValidUuid,
  type ProfileUpdateInput,
  type StudyNiche,
} from '@shared/security';

import {
  fetchMyProfile,
  fetchPublicProfile,
  fetchPublicProfilesByIds,
  fetchPublicProfilesByNiche,
  removeProfileAvatar,
  updateMyAiTutorName,
  uploadProfileAvatar,
  upsertMyProfile,
} from '../api/profileApi';
import { useAuth } from '../context/AuthContext';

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
    enabled: Boolean(niche),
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
        ai_tutor_name:
          input.ai_tutor_name ?? previousMe?.ai_tutor_name ?? 'Anti-Gravity',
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

export function useUpdateAiTutorName(userId: string | null) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (aiTutorName: string) => {
      if (!userId) {
        throw new Error('Sign in again to update your AI tutor name.');
      }
      return updateMyAiTutorName(userId, aiTutorName);
    },
    onSuccess: (profile) => {
      client.setQueryData(queryKeys.profiles.me(profile.id), profile);
    },
    onSettled: () => {
      if (userId) {
        void client.invalidateQueries({
          queryKey: queryKeys.profiles.me(userId),
        });
      }
    },
  });
}

export interface UploadAvatarInput {
  fileUri: string;
  mimeType?: string;
  userId?: string;
}

interface AvatarMutationContext {
  targetUserId?: string;
  previousMe: ProfileRow | null | undefined;
  previousPublic: PublicProfile | null | undefined;
}

/**
 * Uploads a new profile avatar to Supabase Storage and syncs both private
 * (`me`) and public peer caches cleanly on success.
 */
export function useUploadAvatar(hookUserId?: string | null) {
  const client = useQueryClient();
  const { userId: authUserId } = useAuth();

  return useMutation<string, Error, UploadAvatarInput, AvatarMutationContext>({
    mutationFn: ({ fileUri, mimeType, userId }) =>
      uploadProfileAvatar(
        userId ?? hookUserId ?? authUserId ?? '',
        fileUri,
        mimeType,
      ),
    onMutate: async ({ userId }) => {
      const targetUserId = userId ?? hookUserId ?? authUserId ?? '';
      if (!isValidUuid(targetUserId)) {
        return { previousMe: undefined, previousPublic: undefined };
      }

      const meKey = queryKeys.profiles.me(targetUserId);
      const publicKey = queryKeys.profiles.publicById(targetUserId);

      await Promise.all([
        client.cancelQueries({ queryKey: meKey }),
        client.cancelQueries({ queryKey: publicKey }),
      ]);

      return {
        targetUserId,
        previousMe: client.getQueryData<ProfileRow | null>(meKey),
        previousPublic: client.getQueryData<PublicProfile | null>(publicKey),
      };
    },
    onSuccess: (publicUrl, _vars, context) => {
      const targetUserId = context?.targetUserId;
      if (!targetUserId) {
        return;
      }
      const meKey = queryKeys.profiles.me(targetUserId);
      const publicKey = queryKeys.profiles.publicById(targetUserId);
      const nowIso = new Date().toISOString();

      client.setQueryData<ProfileRow | null | undefined>(meKey, (prev) =>
        prev
          ? {
              ...prev,
              avatar_url: publicUrl,
              updated_at: nowIso,
            }
          : prev,
      );
      client.setQueryData<PublicProfile | null | undefined>(publicKey, (prev) =>
        prev
          ? {
              ...prev,
              avatar_url: publicUrl,
            }
          : prev,
      );
    },
    onError: (_err, _vars, context) => {
      if (!context?.targetUserId) {
        return;
      }
      client.setQueryData(
        queryKeys.profiles.me(context.targetUserId),
        context.previousMe,
      );
      client.setQueryData(
        queryKeys.profiles.publicById(context.targetUserId),
        context.previousPublic,
      );
    },
    onSettled: (_data, _err, _vars, context) => {
      const targetUserId = context?.targetUserId ?? hookUserId ?? authUserId;
      if (!targetUserId || !isValidUuid(targetUserId)) {
        return;
      }
      void client.invalidateQueries({
        queryKey: queryKeys.profiles.me(targetUserId),
      });
      void client.invalidateQueries({
        queryKey: ['profiles', 'public'],
      });
    },
  });
}

/**
 * Optimistically clears `avatar_url` across caches, deletes the stored image,
 * and rolls back automatically if removal fails.
 */
export function useRemoveAvatar(hookUserId?: string | null) {
  const client = useQueryClient();
  const { userId: authUserId } = useAuth();

  return useMutation<void, Error, string | void, AvatarMutationContext>({
    mutationFn: (overrideUserId) =>
      removeProfileAvatar(
        (typeof overrideUserId === 'string' ? overrideUserId : undefined) ??
          hookUserId ??
          authUserId ??
          '',
      ),
    onMutate: async (overrideUserId) => {
      const targetUserId =
        (typeof overrideUserId === 'string' ? overrideUserId : undefined) ??
        hookUserId ??
        authUserId ??
        '';

      if (!isValidUuid(targetUserId)) {
        return { previousMe: undefined, previousPublic: undefined };
      }

      const meKey = queryKeys.profiles.me(targetUserId);
      const publicKey = queryKeys.profiles.publicById(targetUserId);

      await Promise.all([
        client.cancelQueries({ queryKey: meKey }),
        client.cancelQueries({ queryKey: publicKey }),
      ]);

      const previousMe = client.getQueryData<ProfileRow | null>(meKey);
      const previousPublic = client.getQueryData<PublicProfile | null>(publicKey);
      const nowIso = new Date().toISOString();

      if (previousMe) {
        client.setQueryData<ProfileRow>(meKey, {
          ...previousMe,
          avatar_url: null,
          updated_at: nowIso,
        });
      }
      if (previousPublic) {
        client.setQueryData<PublicProfile>(publicKey, {
          ...previousPublic,
          avatar_url: null,
        });
      }

      return { targetUserId, previousMe, previousPublic };
    },
    onError: (_err, _vars, context) => {
      if (!context?.targetUserId) {
        return;
      }
      client.setQueryData(
        queryKeys.profiles.me(context.targetUserId),
        context.previousMe,
      );
      client.setQueryData(
        queryKeys.profiles.publicById(context.targetUserId),
        context.previousPublic,
      );
    },
    onSettled: (_data, _err, _vars, context) => {
      const targetUserId = context?.targetUserId ?? hookUserId ?? authUserId;
      if (!targetUserId || !isValidUuid(targetUserId)) {
        return;
      }
      void client.invalidateQueries({
        queryKey: queryKeys.profiles.me(targetUserId),
      });
      void client.invalidateQueries({
        queryKey: ['profiles', 'public'],
      });
    },
  });
}
