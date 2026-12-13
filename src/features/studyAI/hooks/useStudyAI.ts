import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';
import { isUuid } from '@shared/security';

import {
  abandonStudySession,
  createStudySessionWithMaterial,
  fetchFocusPreferences,
  fetchStudySessionById,
  fetchStudySessions,
  generatePostSessionQuiz,
  saveFocusPreferences,
  submitPostSessionQuiz,
} from '../api/studyAiApi';
import type {
  FocusPreferences,
  GeneratedQuizResponse,
  QuizQuestionAnswerInput,
  StartStudySessionInput,
} from '../types';

export function useStudySessions(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.studyAI.sessions(userId ?? ''),
    queryFn: () => fetchStudySessions(userId!),
    enabled: Boolean(userId),
  });
}

export function useStudySession(sessionId: string) {
  return useQuery({
    queryKey: queryKeys.studyAI.session(sessionId),
    queryFn: () => fetchStudySessionById(sessionId),
    enabled: isUuid(sessionId),
  });
}

export function useStartStudySession(userId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: StartStudySessionInput) =>
      createStudySessionWithMaterial(userId!, input),
    onSuccess: (session) => {
      if (userId) {
        void client.invalidateQueries({
          queryKey: queryKeys.studyAI.sessions(userId),
        });
      }
      client.setQueryData(queryKeys.studyAI.session(session.id), session);
    },
  });
}

export function useAbandonStudySession(userId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => abandonStudySession(sessionId, userId!),
    onSuccess: (_data, sessionId) => {
      if (userId) {
        void client.invalidateQueries({
          queryKey: queryKeys.studyAI.sessions(userId),
        });
      }
      void client.invalidateQueries({
        queryKey: queryKeys.studyAI.session(sessionId),
      });
    },
  });
}

export function usePostSessionQuiz(sessionId: string) {
  return useQuery({
    queryKey: queryKeys.studyAI.quiz(sessionId),
    queryFn: () => generatePostSessionQuiz(sessionId),
    enabled: isUuid(sessionId),
    staleTime: Infinity,
  });
}

export function useSubmitPostSessionQuiz(
  sessionId: string,
  userId: string | null,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (answers: Record<string, QuizQuestionAnswerInput>) =>
      submitPostSessionQuiz(sessionId, answers),
    onSuccess: (graded) => {
      client.setQueryData<GeneratedQuizResponse>(
        queryKeys.studyAI.quiz(sessionId),
        (prev) =>
          prev
            ? {
                ...prev,
                submitted: true,
                score: graded.score,
                weakAreas: graded.weakAreas,
                results: graded.results,
              }
            : prev,
      );
      if (userId) {
        void client.invalidateQueries({
          queryKey: queryKeys.studyAI.sessions(userId),
        });
      }
      void client.invalidateQueries({
        queryKey: queryKeys.studyAI.session(sessionId),
      });
    },
  });
}

export function useFocusPreferences(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.studyAI.focusPreferences(userId ?? ''),
    queryFn: () => fetchFocusPreferences(userId!),
    enabled: Boolean(userId),
  });
}

export function useUpdateFocusPreferences(userId: string | null) {
  const client = useQueryClient();

  return useMutation<
    FocusPreferences,
    Error,
    { whitelistedApps: string[]; strictModeEnabled: boolean },
    { previous?: FocusPreferences }
  >({
    mutationFn: ({ whitelistedApps, strictModeEnabled }) =>
      saveFocusPreferences(userId!, whitelistedApps, strictModeEnabled),
    onMutate: async ({ whitelistedApps, strictModeEnabled }) => {
      if (!userId) {
        return {};
      }
      const key = queryKeys.studyAI.focusPreferences(userId);
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<FocusPreferences>(key);

      client.setQueryData<FocusPreferences>(key, {
        user_id: userId,
        whitelisted_apps: Array.from(
          new Set([...whitelistedApps, 'emergency']),
        ),
        strict_mode_enabled: strictModeEnabled,
        updated_at: new Date().toISOString(),
      });

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (userId && context?.previous) {
        client.setQueryData(
          queryKeys.studyAI.focusPreferences(userId),
          context.previous,
        );
      }
    },
    onSettled: () => {
      if (userId) {
        void client.invalidateQueries({
          queryKey: queryKeys.studyAI.focusPreferences(userId),
        });
      }
    },
  });
}
