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
import { Button, colors, radii, Screen, spacing, StatusBanner } from '@shared/ui';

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
  const { sessionId } = route.params;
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
    setSubmitError(null);
    try {
      const graded = await submitQuiz.mutateAsync(answers);
      setResult(graded);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to grade quiz',
      );
    }
  };

  if (isLoading) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>
          Generating 10 tailored questions from your study material…
        </Text>
      </Screen>
    );
  }

  if (generateError) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <StatusBanner
          message={
            generateError instanceof Error
              ? generateError.message
              : 'Unable to generate quiz'
          }
          tone="error"
        />
        <Button label="Retry Quiz Generation" onPress={() => void refetch()} />
      </Screen>
    );
  }

  if (result) {
    return (
      <Screen>
        <Text style={styles.title}>Session Quiz Results</Text>
        <View style={styles.scoreCard}>
          <Text style={styles.scoreLabel}>Final Score</Text>
          <Text style={styles.scoreValue}>
            {result.score} / {result.totalQuestions}
          </Text>
          {result.weakAreas.length > 0 ? (
            <View style={styles.weakAreasContainer}>
              <Text style={styles.weakTitle}>Weak Areas to Review</Text>
              <View style={styles.weakChips}>
                {result.weakAreas.map((area) => (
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

        {result.results.map((item, idx) => (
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

        <Button
          label="Back to Study AI"
          onPress={() => navigation.popToTop()}
        />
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
      <Text style={styles.title}>Post-Session Check (10 Questions)</Text>
      <Text style={styles.subtitle}>
        Answered {answeredCount} / {questions.length}
      </Text>

      {submitError ? (
        <StatusBanner message={submitError} tone="error" />
      ) : null}

      {quizData?.submitted && quizData.score !== null && quizData.score !== undefined ? (
        <View style={styles.scoreCard}>
          <Text style={styles.scoreLabel}>Completed Session Score</Text>
          <Text style={styles.scoreValue}>{quizData.score} / 10</Text>
          {quizData.weakAreas && quizData.weakAreas.length > 0 ? (
            <Text style={styles.weakTitle}>
              Weak Areas: {quizData.weakAreas.join(', ')}
            </Text>
          ) : null}
        </View>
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
              <View style={styles.optionsList}>
                {question.options.map((option, optIdx) => {
                  const selected = entry?.selectedOptionIndex === optIdx;
                  return (
                    <Pressable
                      key={`${question.id}-${optIdx}`}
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
                style={styles.shortInput}
                multiline
                textAlignVertical="top"
                placeholder="Write a concise conceptual answer…"
                placeholderTextColor={colors.textMuted}
                value={entry?.textAnswer ?? ''}
                onChangeText={(text) => handleTextAnswer(question.id, text)}
                maxLength={1000}
              />
            )}
          </View>
        );
      })}

      <Button
        label="Submit Quiz & Save Score"
        loading={submitQuiz.isPending}
        onPress={() => void handleSubmit()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  title: {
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
    borderColor: '#BFDBFE',
    marginBottom: spacing.lg,
  },
  scoreLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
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
    color: colors.danger,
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
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
  },
  perfectText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.success,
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
    borderColor: '#BBF7D0',
  },
  cardWrong: {
    borderColor: '#FECACA',
  },
  questionMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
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
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  optionButtonSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  optionText: {
    fontSize: 14,
    color: colors.text,
  },
  optionTextSelected: {
    fontWeight: '600',
    color: colors.primary,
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
