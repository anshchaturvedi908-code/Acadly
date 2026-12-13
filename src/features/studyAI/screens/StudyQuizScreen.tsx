import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuth } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { isUuid, redactErrorForUser } from '@shared/security';
import {
  Button,
  radii,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import {
  usePostSessionQuiz,
  useSubmitPostSessionQuiz,
} from '../hooks/useStudyAI';
import type {
  QuizQuestionAnswerInput,
  QuizSubmissionResult,
} from '../types';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'StudyQuiz'>;

export function StudyQuizScreen({ route, navigation }: Props) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const rawSessionId = route.params?.sessionId ?? '';
  const sessionId = isUuid(rawSessionId) ? rawSessionId.trim() : '';
  const isOffline = useIsOffline();
  const { userId } = useAuth();
  const {
    data: quizData,
    isLoading,
    error: generateError,
    refetch,
  } = usePostSessionQuiz(sessionId);
  const submitQuiz = useSubmitPostSessionQuiz(sessionId, userId);

  const [answers, setAnswers] = useState<
    Record<string, QuizQuestionAnswerInput>
  >({});
  const [result, setResult] = useState<QuizSubmissionResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const goBackToSetup = () => {
    if (navigation.canGoBack()) {
      navigation.popToTop();
    } else {
      navigation.navigate('StudyAISetup');
    }
  };

  if (!sessionId) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <StatusBanner message="Invalid quiz session link." tone="error" />
        <Button label="Back to Study AI" onPress={goBackToSetup} />
      </Screen>
    );
  }

  const questions = quizData?.questions ?? [];

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: { selectedOptionIndex: optionIndex },
    }));
  };

  const handleTextAnswer = (questionId: string, textAnswer: string) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: { textAnswer },
    }));
  };

  const handleSubmit = async () => {
    if (submitQuiz.isPending || isOffline) {
      return;
    }
    setSubmitError(null);
    try {
      const graded = await submitQuiz.mutateAsync(answers);
      setResult(graded);
    } catch (err) {
      setSubmitError(redactErrorForUser(err));
    }
  };

  if (isLoading) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.loadingText}>
          Generating 10 tailored questions from your study material…
        </Text>
        <Button label="Back to Study AI" variant="ghost" onPress={goBackToSetup} />
      </Screen>
    );
  }

  if (generateError) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <StatusBanner
          message={redactErrorForUser(generateError)}
          tone="error"
        />
        <Button
          label="Retry Quiz Generation"
          disabled={isOffline}
          onPress={() => void refetch()}
        />
        <Button
          label="Back to Study AI"
          variant="secondary"
          onPress={goBackToSetup}
        />
      </Screen>
    );
  }

  const completedScore = result?.score ?? quizData?.score ?? null;
  const completedWeakAreas = result?.weakAreas ?? quizData?.weakAreas ?? [];
  const completedResults = result?.results ?? quizData?.results ?? [];
  const isAlreadyCompleted = Boolean(result || quizData?.submitted);

  if (isAlreadyCompleted) {
    return (
      <Screen>
        <Text style={styles.title} accessibilityRole="header">
          Session Quiz Results
        </Text>
        <View style={styles.scoreCard}>
          <Text style={styles.scoreLabel}>Final Score</Text>
          <Text style={styles.scoreValue}>
            {completedScore ?? 0} / {result?.totalQuestions ?? 10}
          </Text>
          {completedWeakAreas.length > 0 ? (
            <View style={styles.weakAreasContainer}>
              <Text style={styles.weakTitle}>Weak Areas to Review</Text>
              <View style={styles.weakChips}>
                {completedWeakAreas.map((area) => (
                  <Text key={area} style={styles.weakChip}>
                    {area}
                  </Text>
                ))}
              </View>
            </View>
          ) : (
            <Text style={styles.perfectText}>
              Strong mastery across all covered topics!
            </Text>
          )}
        </View>

        {completedResults.map((item, idx) => (
          <View
            key={item.questionId}
            style={[
              styles.card,
              item.isCorrect ? styles.cardCorrect : styles.cardWrong,
            ]}
          >
            <Text style={styles.questionMeta}>
              Q{idx + 1} • {item.topicTag} •{' '}
              {item.isCorrect ? 'Correct' : 'Needs Review'}
            </Text>
            <Text style={styles.questionPrompt}>{item.prompt}</Text>
            <Text style={styles.reviewLine}>
              Your answer: <Text style={styles.bold}>{item.userAnswer}</Text>
            </Text>
            {!item.isCorrect ? (
              <Text style={styles.reviewLine}>
                Correct answer:{' '}
                <Text style={styles.bold}>{item.correctAnswer}</Text>
              </Text>
            ) : null}
            <Text style={styles.explanation}>{item.explanation}</Text>
          </View>
        ))}

        <Button label="Back to Study AI" onPress={goBackToSetup} />
      </Screen>
    );
  }

  const answeredCount = questions.filter((q) => {
    const entry = answers[q.id];
    if (q.type === 'mcq') {
      return typeof entry?.selectedOptionIndex === 'number';
    }
    return Boolean(entry?.textAnswer?.trim());
  }).length;

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Text style={styles.title} accessibilityRole="header">
          Post-Session Check (10 Questions)
        </Text>
        <Button label="Back" variant="ghost" onPress={goBackToSetup} />
      </View>
      <Text style={styles.subtitle}>
        Answered {answeredCount} / {questions.length}
      </Text>

      {submitError ? (
        <StatusBanner message={submitError} tone="error" />
      ) : null}

      {questions.map((question, idx) => {
        const entry = answers[question.id];
        return (
          <View key={question.id} style={styles.card}>
            <Text style={styles.questionMeta}>
              Question {idx + 1} • {question.topicTag} •{' '}
              {question.type === 'mcq' ? 'Multiple Choice' : 'Short Concept'}
            </Text>
            <Text style={styles.questionPrompt}>{question.prompt}</Text>

            {question.type === 'mcq' ? (
              <View style={styles.optionsList} accessibilityRole="radiogroup">
                {question.options.map((option, optIdx) => {
                  const selected = entry?.selectedOptionIndex === optIdx;
                  return (
                    <Pressable
                      key={`${question.id}-${optIdx}`}
                      accessibilityRole="radio"
                      accessibilityLabel={option}
                      accessibilityState={{ selected }}
                      onPress={() => handleSelectOption(question.id, optIdx)}
                      style={[
                        styles.optionButton,
                        selected && styles.optionButtonSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionText,
                          selected && styles.optionTextSelected,
                        ]}
                      >
                        {option}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <TextInput
                accessibilityLabel={`Answer for question ${idx + 1}`}
                style={styles.shortInput}
                multiline
                textAlignVertical="top"
                placeholder="Write a concise conceptual answer…"
                placeholderTextColor={colors.textMuted}
                keyboardAppearance={isDark ? 'dark' : 'light'}
                value={entry?.textAnswer ?? ''}
                onChangeText={(text) => handleTextAnswer(question.id, text)}
                maxLength={1000}
              />
            )}
          </View>
        );
      })}

      <Button
        label={
          isOffline
            ? 'Offline — Reconnect to Submit Quiz'
            : 'Submit Quiz & Save Score'
        }
        loading={submitQuiz.isPending}
        disabled={isOffline || answeredCount === 0}
        onPress={() => void handleSubmit()}
      />
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    loadingText: {
      fontSize: 15,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    title: {
      flex: 1,
      fontSize: 25,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    subtitle: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    scoreCard: {
      backgroundColor: colors.primarySoft,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      marginBottom: spacing.lg,
    },
    scoreLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
      textTransform: 'uppercase',
    },
    scoreValue: {
      fontSize: 34,
      fontWeight: '800',
      color: colors.text,
      marginVertical: spacing.xs,
    },
    weakAreasContainer: {
      marginTop: spacing.sm,
    },
    weakTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.dangerText,
      marginBottom: spacing.xs,
    },
    weakChips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    weakChip: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.dangerText,
      backgroundColor: colors.dangerSoft,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.full,
    },
    perfectText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.successText,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.md,
    },
    cardCorrect: {
      borderColor: colors.successBorder,
    },
    cardWrong: {
      borderColor: colors.dangerBorder,
    },
    questionMeta: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
      marginBottom: spacing.xs,
    },
    questionPrompt: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
      lineHeight: 21,
      marginBottom: spacing.md,
    },
    optionsList: {
      gap: spacing.sm,
    },
    optionButton: {
      minHeight: 44,
      justifyContent: 'center',
      padding: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    optionButtonSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
    },
    optionText: {
      fontSize: 14,
      color: colors.text,
    },
    optionTextSelected: {
      fontWeight: '600',
      color: colors.primaryText,
    },
    shortInput: {
      minHeight: 84,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      padding: spacing.md,
      fontSize: 14,
      color: colors.text,
    },
    reviewLine: {
      fontSize: 13,
      color: colors.text,
      marginBottom: 4,
    },
    bold: {
      fontWeight: '700',
    },
    explanation: {
      marginTop: spacing.xs,
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
    },
  });
