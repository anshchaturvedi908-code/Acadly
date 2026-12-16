import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { queryKeys } from '@shared/api';
import {
  isValidUuid,
  redactErrorForUser,
  sanitizePlainText,
} from '@shared/security';

import {
  abandonStudySession,
  askStudyTutor,
  createStudySessionWithMaterial,
  createTutorDocumentSession,
  fetchFocusPreferences,
  fetchStudySessionById,
  fetchStudySessions,
  fetchStudyTutorHistory,
  finishStudySessionTimer,
  generatePostSessionQuiz,
  generateTutorThreadId,
  resolveTutorTargetId,
  saveFocusPreferences,
  submitPostSessionQuiz,
} from '../api/studyAiApi';
import { pickStudyDocumentFile } from '../utils/pickStudyDocument';
import type {
  AskStudyTutorResponse,
  FocusPreferences,
  GeneratedQuizResponse,
  PickedStudyFile,
  QuizQuestionAnswerInput,
  StartStudySessionInput,
  StudySessionSummary,
  TutorChatMessage,
  TutorThreadTarget,
} from '../types';

export function useStudySessions(userId: string | null, limit = 20) {
  return useQuery({
    queryKey: [...queryKeys.studyAI.sessions(userId ?? ''), limit],
    queryFn: () => fetchStudySessions(userId!, limit),
    enabled: Boolean(userId),
  });
}

export function useStudySession(sessionId: string) {
  return useQuery({
    queryKey: queryKeys.studyAI.session(sessionId),
    queryFn: () => fetchStudySessionById(sessionId),
    enabled: isValidUuid(sessionId),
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

export function useFinishStudySessionTimer(userId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => finishStudySessionTimer(sessionId),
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
    enabled: Boolean(sessionId),
    staleTime: 60_000,
    enabled: isValidUuid(sessionId),
    staleTime: Infinity,
  });
}

const TUTOR_THREAD_STORAGE_PREFIX = 'studysync:tutor:thread:';

export function useStudyTutorHistory(
  target?: string | TutorThreadTarget,
  enabled = true,
) {
  const targetId = resolveTutorTargetId(target);
  return useQuery({
    queryKey: queryKeys.studyAI.tutor(targetId ?? 'none'),
    queryFn: () => fetchStudyTutorHistory(target!),
    enabled: enabled && Boolean(targetId),
    staleTime: 30_000,
  });
}

export function useAskStudyTutor(defaultTarget?: string | TutorThreadTarget) {
  const client = useQueryClient();
  return useMutation<
    AskStudyTutorResponse,
    Error,
    { prompt: string; target?: string | TutorThreadTarget },
    {
      queryKey?: ReturnType<typeof queryKeys.studyAI.tutor>;
      previous?: TutorChatMessage[];
    }
  >({
    mutationFn: ({ prompt, target }) =>
      askStudyTutor(prompt, target ?? defaultTarget),
    onMutate: async ({ prompt, target }) => {
      const targetId = resolveTutorTargetId(target ?? defaultTarget);
      if (!targetId) {
        return {};
      }
      const key = queryKeys.studyAI.tutor(targetId);
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<TutorChatMessage[]>(key) ?? [];
      const optimisticUser: TutorChatMessage = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: prompt,
        created_at: new Date().toISOString(),
      };
      client.setQueryData<TutorChatMessage[]>(key, [...previous, optimisticUser]);
      return { queryKey: key, previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.queryKey && context.previous) {
        client.setQueryData<TutorChatMessage[]>(
          context.queryKey,
          context.previous,
        );
      }
    },
    onSuccess: (data, _vars, context) => {
      if (context?.queryKey) {
        client.setQueryData<TutorChatMessage[]>(
          context.queryKey,
          (current = []) => [
            ...current,
            {
              id: `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              role: 'assistant',
              content: data.reply,
              created_at: new Date().toISOString(),
            },
          ],
        );
        void client.invalidateQueries({ queryKey: context.queryKey });
      }
    },
  });
}

export function useUploadTutorDocument() {
  const client = useQueryClient();
  return useMutation<
    StudySessionSummary,
    Error,
    { userId: string; file: PickedStudyFile }
  >({
    mutationFn: ({ userId, file }) =>
      createTutorDocumentSession(userId, file),
    onSuccess: (session, { userId }) => {
      client.setQueryData<StudySessionSummary>(
        queryKeys.studyAI.session(session.id),
        session,
      );
      void client.invalidateQueries({
        queryKey: queryKeys.studyAI.sessions(userId),
      });
    },
  });
}

export function useStudyTutorController({
  userId,
  sessionId,
  sessionTitle,
  sourceFileName,
  isOffline,
}: {
  userId: string | null;
  sessionId?: string;
  sessionTitle?: string;
  sourceFileName?: string | null;
  isOffline: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [standaloneThreadId, setStandaloneThreadId] = useState<string>(() =>
    generateTutorThreadId(),
  );
  const [detachedToStandalone, setDetachedToStandalone] = useState(false);
  const [attachedSession, setAttachedSession] =
    useState<StudySessionSummary | null>(null);

  const userTouchedThreadRef = useRef(false);
  const sendingRef = useRef(false);
  const attachingRef = useRef(false);
  const activeUserIdRef = useRef<string | null>(userId);
  activeUserIdRef.current = userId;

  useEffect(() => {
    setAttachedSession(null);
    setDetachedToStandalone(false);
    userTouchedThreadRef.current = false;

    if (!userId) {
      setStandaloneThreadId(generateTutorThreadId());
      return undefined;
    }

    let cancelled = false;
    const storageKey = `${TUTOR_THREAD_STORAGE_PREFIX}${userId}`;
    const candidateFallback = generateTutorThreadId();

    AsyncStorage.getItem(storageKey)
      .then((stored) => {
        if (cancelled || userTouchedThreadRef.current) {
          return;
        }
        if (stored && isValidUuid(stored)) {
          setStandaloneThreadId(stored);
          return;
        }
        setStandaloneThreadId(candidateFallback);
        void AsyncStorage.setItem(storageKey, candidateFallback).catch(
          () => undefined,
        );
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const propValidSessionId =
    sessionId && isValidUuid(sessionId) ? sessionId : undefined;

  useEffect(() => {
    setAttachedSession(null);
    setDetachedToStandalone(false);
    setError(null);
  }, [propValidSessionId]);

  const attachedValidSession =
    attachedSession && isValidUuid(attachedSession.id)
      ? attachedSession
      : null;

  const activeSessionId = attachedValidSession
    ? attachedValidSession.id
    : !detachedToStandalone
      ? propValidSessionId
      : undefined;

  const activeContextTitle = attachedValidSession
    ? attachedValidSession.title
    : activeSessionId === propValidSessionId && propValidSessionId
      ? sessionTitle
      : undefined;

  const activeSourceFileName = attachedValidSession
    ? (attachedValidSession.source_file_name ?? undefined)
    : activeSessionId === propValidSessionId && propValidSessionId
      ? (sourceFileName ?? undefined)
      : undefined;

  const activeTarget: TutorThreadTarget = useMemo(
    () =>
      activeSessionId
        ? { sessionId: activeSessionId }
        : { threadId: standaloneThreadId },
    [activeSessionId, standaloneThreadId],
  );

  const historyQuery = useStudyTutorHistory(activeTarget, visible);
  const askMutation = useAskStudyTutor(activeTarget);
  const uploadDocumentMutation = useUploadTutorDocument();
  const { mutateAsync: askMutateAsync, isPending: isSending } = askMutation;
  const {
    mutateAsync: uploadDocumentMutateAsync,
    isPending: isAttachingDocument,
  } = uploadDocumentMutation;

  const openTutor = useCallback(() => {
    setDetachedToStandalone(false);
    setError(null);
    setVisible(true);
  }, []);

  const openSessionTutor = useCallback((session: StudySessionSummary) => {
    if (!isValidUuid(session.id)) {
      return;
    }
    setAttachedSession(session);
    setDetachedToStandalone(false);
    setError(null);
    setVisible(true);
  }, []);

  const closeTutor = useCallback(() => {
    setVisible(false);
  }, []);

  const startNewTopic = useCallback(() => {
    if (
      sendingRef.current ||
      isSending ||
      attachingRef.current ||
      isAttachingDocument
    ) {
      return;
    }
    const nextThreadId = generateTutorThreadId();
    userTouchedThreadRef.current = true;
    setAttachedSession(null);
    setDetachedToStandalone(true);
    setStandaloneThreadId(nextThreadId);
    setError(null);
    setPrompt('');

    if (userId) {
      void AsyncStorage.setItem(
        `${TUTOR_THREAD_STORAGE_PREFIX}${userId}`,
        nextThreadId,
      ).catch(() => undefined);
    }
  }, [isAttachingDocument, isSending, userId]);

  const attachDocument = useCallback(async () => {
    const currentUserId = userId;
    if (
      !currentUserId ||
      isOffline ||
      sendingRef.current ||
      isSending ||
      attachingRef.current ||
      isAttachingDocument
    ) {
      return;
    }

    attachingRef.current = true;
    setError(null);

    try {
      const pickedFile = await pickStudyDocumentFile();
      if (!pickedFile || activeUserIdRef.current !== currentUserId) {
        return;
      }

      const createdSession = await uploadDocumentMutateAsync({
        userId: currentUserId,
        file: pickedFile,
      });
      if (activeUserIdRef.current !== currentUserId) {
        return;
      }

      setDetachedToStandalone(false);
      setAttachedSession(createdSession);
    } catch (err) {
      if (activeUserIdRef.current === currentUserId) {
        setError(redactErrorForUser(err));
      }
    } finally {
      attachingRef.current = false;
    }
  }, [
    isAttachingDocument,
    isOffline,
    isSending,
    uploadDocumentMutateAsync,
    userId,
  ]);

  const sendPrompt = useCallback(async () => {
    const trimmed = sanitizePlainText(prompt, 4000);
    if (
      !trimmed ||
      isOffline ||
      sendingRef.current ||
      isSending ||
      attachingRef.current ||
      isAttachingDocument
    ) {
      return;
    }

    sendingRef.current = true;
    setError(null);
    setPrompt('');
    const targetSnapshot = activeTarget;

    try {
      await askMutateAsync({
        prompt: trimmed,
        target: targetSnapshot,
      });
    } catch (err) {
      setPrompt((current) => (current ? current : trimmed));
      setError(redactErrorForUser(err));
    } finally {
      sendingRef.current = false;
    }
  }, [
    activeTarget,
    askMutateAsync,
    isAttachingDocument,
    isOffline,
    isSending,
    prompt,
  ]);

  const sendVoicePrompt = useCallback(
    async (voicePrompt: string) => {
      const trimmed = sanitizePlainText(voicePrompt, 4000);
      if (!trimmed) {
        throw new Error('Voice question is empty.');
      }
      if (
        isOffline ||
        sendingRef.current ||
        isSending ||
        attachingRef.current ||
        isAttachingDocument
      ) {
        throw new Error('The Study AI Tutor is not ready for a voice question.');
      }

      sendingRef.current = true;
      try {
        return await askMutateAsync({
          prompt: trimmed,
          target: activeTarget,
        });
      } finally {
        sendingRef.current = false;
      }
    },
    [
      activeTarget,
      askMutateAsync,
      isAttachingDocument,
      isOffline,
      isSending,
    ],
  );

  const historyErrorMessage = historyQuery.isError
    ? redactErrorForUser(historyQuery.error)
    : null;

  return {
    visible,
    contextTitle: activeContextTitle,
    sourceFileName: activeSourceFileName,
    messages: historyQuery.data ?? [],
    loadingHistory: historyQuery.isLoading,
    prompt,
    setPrompt,
    sending: isSending,
    attachingDocument: isAttachingDocument,
    canAttachDocument: Boolean(userId),
    error: error ?? historyErrorMessage,
    openTutor,
    openSessionTutor,
    closeTutor,
    attachDocument: () => {
      void attachDocument();
    },
    clearAttachedDocument: startNewTopic,
    startNewTopic,
    sendPrompt,
    sendVoicePrompt,
  };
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
