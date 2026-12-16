import { useCallback, useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

import { redactErrorForUser, sanitizePlainText } from '@shared/security';

import type { AskStudyTutorResponse } from '../types';
import {
  extractWakeWordQuestion,
  splitTextForSpeech,
} from '../utils/voiceTutor';

interface VoiceTutorOptions {
  aiTutorName?: string;
  askQuestion: (question: string) => Promise<AskStudyTutorResponse>;
  language?: string;
}

interface VoiceTutorState {
  isEnabled: boolean;
  isStarting: boolean;
  isListening: boolean;
  isAwake: boolean;
  isSpeaking: boolean;
  transcript: string;
  lastQuestion: string | null;
  lastReply: string | null;
  error: string | null;
  startListening: () => Promise<void>;
  stopListening: () => Promise<void>;
}

interface SpeechSubscription {
  remove: () => void;
}

const RESTART_DELAY_MS = 300;

function speechRecognitionErrorMessage(errorCode: string): string {
  if (errorCode === 'not-allowed') {
    return 'Allow microphone and speech-recognition access to use Voice Tutor.';
  }
  if (errorCode === 'service-not-allowed') {
    return 'Speech recognition is unavailable on this device.';
  }
  if (errorCode === 'language-not-supported') {
    return 'The selected speech-recognition language is unavailable.';
  }
  if (errorCode === 'audio-capture') {
    return 'The microphone could not be started.';
  }
  return 'Speech recognition stopped unexpectedly. Try starting Voice Tutor again.';
}

export function useVoiceTutor({
  aiTutorName = 'Anti-Gravity',
  askQuestion,
  language = 'en-US',
}: VoiceTutorOptions): VoiceTutorState {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isAwake, setIsAwake] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(false);
  const enabledRef = useRef(false);
  const awakeRef = useRef(false);
  const processingRef = useRef(false);
  const speakingRef = useRef(false);
  const generationRef = useRef(0);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subscriptionsRef = useRef<SpeechSubscription[]>([]);
  const removeListenersRef = useRef<() => void>(() => {});
  const optionsRef = useRef({ aiTutorName, askQuestion, language });
  optionsRef.current = { aiTutorName, askQuestion, language };

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const removeListeners = useCallback(() => {
    for (const subscription of subscriptionsRef.current) {
      subscription.remove();
    }
    subscriptionsRef.current = [];
  }, []);
  removeListenersRef.current = removeListeners;

  const failListening = useCallback(
    (message: string) => {
      enabledRef.current = false;
      awakeRef.current = false;
      processingRef.current = false;
      speakingRef.current = false;
      clearRestartTimer();
      removeListenersRef.current();
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        console.warn('[VoiceTutor] Recognition shutdown failed.');
      }
      void Speech.stop().catch(() => {
        console.warn('[VoiceTutor] Speech shutdown failed.');
      });
      if (mountedRef.current) {
        setIsEnabled(false);
        setIsStarting(false);
        setIsListening(false);
        setIsAwake(false);
        setIsSpeaking(false);
        setError(message);
      }
    },
    [clearRestartTimer],
  );

  const startNativeRecognition = useCallback((generation: number) => {
    if (
      !enabledRef.current ||
      generation !== generationRef.current ||
      processingRef.current ||
      speakingRef.current
    ) {
      return;
    }

    try {
      const currentOptions = optionsRef.current;
      ExpoSpeechRecognitionModule.start({
        lang: currentOptions.language,
        interimResults: true,
        continuous: true,
        contextualStrings: [currentOptions.aiTutorName],
        requiresOnDeviceRecognition: true,
        recordingOptions: { persist: false },
      });
    } catch (recognitionError) {
      failListening(redactErrorForUser(recognitionError));
    }
  }, [failListening]);

  const scheduleRecognitionRestart = useCallback(
    (generation: number) => {
      clearRestartTimer();
      restartTimerRef.current = setTimeout(() => {
        restartTimerRef.current = null;
        startNativeRecognition(generation);
      }, RESTART_DELAY_MS);
    },
    [clearRestartTimer, startNativeRecognition],
  );

  const finishAnswer = useCallback(
    (generation: number) => {
      if (
        generation !== generationRef.current ||
        !enabledRef.current ||
        !mountedRef.current
      ) {
        return;
      }
      speakingRef.current = false;
      processingRef.current = false;
      setIsSpeaking(false);
      scheduleRecognitionRestart(generation);
    },
    [scheduleRecognitionRestart],
  );

  const speakReply = useCallback(
    (reply: string, generation: number) => {
      const chunks = splitTextForSpeech(reply, Speech.maxSpeechInputLength);
      if (chunks.length === 0) {
        processingRef.current = false;
        scheduleRecognitionRestart(generation);
        return;
      }

      speakingRef.current = true;
      setIsSpeaking(true);
      let chunkIndex = 0;
      let finished = false;

      const finish = () => {
        if (finished) {
          return;
        }
        finished = true;
        finishAnswer(generation);
      };

      const speakNextChunk = () => {
        if (
          generation !== generationRef.current ||
          !enabledRef.current ||
          !mountedRef.current
        ) {
          finish();
          return;
        }

        const chunk = chunks[chunkIndex];
        if (chunk === undefined) {
          finish();
          return;
        }

        try {
          Speech.speak(chunk, {
            language: optionsRef.current.language,
            onDone: () => {
              chunkIndex += 1;
              speakNextChunk();
            },
            onStopped: finish,
            onError: () => {
              if (mountedRef.current) {
                setError('The tutor reply could not be spoken aloud.');
              }
              finish();
            },
          });
        } catch {
          if (mountedRef.current) {
            setError('The tutor reply could not be spoken aloud.');
          }
          finish();
        }
      };

      speakNextChunk();
    },
    [finishAnswer, scheduleRecognitionRestart],
  );

  const answerQuestion = useCallback(
    async (question: string, generation: number) => {
      if (
        !question ||
        processingRef.current ||
        generation !== generationRef.current
      ) {
        return;
      }

      processingRef.current = true;
      awakeRef.current = false;
      setIsAwake(false);
      setIsListening(false);
      setTranscript(question);
      setLastQuestion(question);
      setLastReply(null);
      setError(null);

      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        failListening('Voice recognition could not be paused to answer.');
        return;
      }

      try {
        const response = await optionsRef.current.askQuestion(question);
        if (
          !enabledRef.current ||
          generation !== generationRef.current ||
          !mountedRef.current
        ) {
          return;
        }
        const reply = response.reply.trim();
        if (!reply) {
          throw new Error('The tutor returned an empty reply.');
        }
        setLastReply(reply);
        speakReply(reply, generation);
      } catch (requestError) {
        if (
          enabledRef.current &&
          generation === generationRef.current &&
          mountedRef.current
        ) {
          setError(redactErrorForUser(requestError));
          processingRef.current = false;
          scheduleRecognitionRestart(generation);
        }
      }
    },
    [failListening, scheduleRecognitionRestart, speakReply],
  );

  const attachListeners = useCallback(
    (generation: number) => {
      removeListeners();
      subscriptionsRef.current.push(
        ExpoSpeechRecognitionModule.addListener('start', () => {
          if (enabledRef.current && mountedRef.current) {
            setIsStarting(false);
            setIsListening(true);
          }
        }),
      );
      subscriptionsRef.current.push(
        ExpoSpeechRecognitionModule.addListener('result', (event) => {
          if (
            !enabledRef.current ||
            generation !== generationRef.current ||
            !mountedRef.current
          ) {
            return;
          }

          const currentTranscript =
            event.results[0]?.transcript.trim() ?? '';
          if (!currentTranscript) {
            return;
          }

          setTranscript(currentTranscript);
          const wakeMatch = extractWakeWordQuestion(
            currentTranscript,
            optionsRef.current.aiTutorName,
          );
          if (wakeMatch.matched) {
            awakeRef.current = true;
            setIsAwake(true);
          }

          if (!event.isFinal) {
            return;
          }

          const question =
            wakeMatch.question ??
            (awakeRef.current && !wakeMatch.matched
              ? currentTranscript
              : null);
          const cleanQuestion = question
            ? sanitizePlainText(question, 4000)
            : '';
          if (cleanQuestion) {
            void answerQuestion(cleanQuestion, generation);
          }
        }),
      );
      subscriptionsRef.current.push(
        ExpoSpeechRecognitionModule.addListener('error', (event) => {
          if (
            !enabledRef.current ||
            generation !== generationRef.current ||
            event.error === 'aborted'
          ) {
            return;
          }
          if (event.error === 'no-speech' || event.error === 'speech-timeout') {
            return;
          }
          failListening(speechRecognitionErrorMessage(event.error));
        }),
      );
      subscriptionsRef.current.push(
        ExpoSpeechRecognitionModule.addListener('end', () => {
          if (!enabledRef.current || generation !== generationRef.current) {
            return;
          }
          setIsListening(false);
          if (!processingRef.current && !speakingRef.current) {
            scheduleRecognitionRestart(generation);
          }
        }),
      );
    },
    [answerQuestion, failListening, removeListeners, scheduleRecognitionRestart],
  );

  const startListening = useCallback(async () => {
    if (enabledRef.current) {
      return;
    }
    if (!optionsRef.current.aiTutorName.trim()) {
      setError('Set an AI tutor name before starting Voice Tutor.');
      return;
    }

    const generation = generationRef.current + 1;
    generationRef.current = generation;
    enabledRef.current = true;
    setIsEnabled(true);
    awakeRef.current = false;
    processingRef.current = false;
    speakingRef.current = false;
    setIsStarting(true);
    setError(null);
    setTranscript('');
    setIsAwake(false);
    setIsSpeaking(false);

    try {
      const permission =
        await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (
        !enabledRef.current ||
        generation !== generationRef.current
      ) {
        return;
      }
      if (!permission.granted) {
        failListening(
          'Microphone and speech-recognition permissions are required for Voice Tutor.',
        );
        return;
      }

      attachListeners(generation);
      startNativeRecognition(generation);
    } catch (permissionOrStartError) {
      if (generation === generationRef.current && enabledRef.current) {
        failListening(redactErrorForUser(permissionOrStartError));
      }
    }
  }, [attachListeners, failListening, startNativeRecognition]);

  const stopListening = useCallback(async () => {
    enabledRef.current = false;
    setIsEnabled(false);
    awakeRef.current = false;
    processingRef.current = false;
    speakingRef.current = false;
    generationRef.current += 1;
    clearRestartTimer();
    removeListeners();
    setIsStarting(false);
    setIsListening(false);
    setIsAwake(false);
    setIsSpeaking(false);
    setError(null);

    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      setError('Voice recognition could not be stopped cleanly.');
    }

    try {
      await Speech.stop();
    } catch {
      if (mountedRef.current) {
        setError('Tutor speech could not be stopped cleanly.');
      }
    }
  }, [clearRestartTimer, removeListeners]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      enabledRef.current = false;
      generationRef.current += 1;
      clearRestartTimer();
      removeListenersRef.current();
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        console.warn('[VoiceTutor] Recognition cleanup failed.');
      }
      void Speech.stop().catch(() => {
        console.warn('[VoiceTutor] Speech cleanup failed.');
      });
    };
  }, [clearRestartTimer]);

  return {
    isEnabled,
    isStarting,
    isListening,
    isAwake,
    isSpeaking,
    transcript,
    lastQuestion,
    lastReply,
    error,
    startListening,
    stopListening,
  };
}
