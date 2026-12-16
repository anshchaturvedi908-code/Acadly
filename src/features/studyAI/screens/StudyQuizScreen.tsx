import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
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
  hairline,
  PressableScale,
  radii,
  Screen,
  SkeletonBox,
  spacing,
  StatusBanner,
  tabularNums,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import { StudyTutorModal } from '../components/StudyTutorModal';
import {
  usePostSessionQuiz,
  useStudySession,
  useStudyTutorController,
  useSubmitPostSessionQuiz,
} from '../hooks/useStudyAI';
import { formatStudyPlainText } from '../utils/formatStudyText';
import type {
  QuizQuestionAnswerInput,
  QuizSubmissionResult,
} from '../types';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'StudyQuiz'>;

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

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
  const { data: session } = useStudySession(sessionId);
  const submitQuiz = useSubmitPostSessionQuiz(sessionId, userId);
  const tutor = useStudyTutorController({
    userId,
    sessionId,
    sessionTitle: session?.title,
    sourceFileName: session?.source_file_name,
    isOffline,
  });

  const [answers, setAnswers] = useState<
    Record<string, QuizQuestionAnswerInput>
  >({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [result, setResult] = useState<QuizSubmissionResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [expandedReviewIds, setExpandedReviewIds] = useState<
    Record<string, boolean>
  >({});

  const progressAnim = useRef(new Animated.Value(0)).current;
  const cardSlideAnim = useRef(new Animated.Value(0)).current;

  const goBackToSetup = () => {
    if (navigation.canGoBack()) {
      navigation.popToTop();
    } else {
      navigation.navigate('StudyAISetup');
    }
  };

  const questions = quizData?.questions ?? [];
  const totalQuestions = questions.length > 0 ? questions.length : 10;
  const clampedIndex = Math.min(
    Math.max(0, activeIndex),
    Math.max(0, questions.length - 1),
  );
  const currentQuestion = questions[clampedIndex];

  const completedScore = result?.score ?? quizData?.score ?? null;
  const completedWeakAreas = result?.weakAreas ?? quizData?.weakAreas ?? [];
  const completedResults = result?.results ?? quizData?.results ?? [];
  const isAlreadyCompleted = Boolean(result || quizData?.submitted);

  const answeredCount = questions.filter((q) => {
    const entry = answers[q.id];
    if (q.type === 'mcq') {
      return typeof entry?.selectedOptionIndex === 'number';
    }
    return Boolean(entry?.textAnswer?.trim());
  }).length;

  useEffect(() => {
    const targetProgress =
      questions.length > 0 ? (clampedIndex + 1) / questions.length : 0;
    Animated.timing(progressAnim, {
      toValue: targetProgress,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [clampedIndex, progressAnim, questions.length]);

  useEffect(() => {
    cardSlideAnim.setValue(0);
    Animated.timing(cardSlideAnim, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [cardSlideAnim, clampedIndex]);

  useEffect(() => {
    if (!isAlreadyCompleted || completedResults.length === 0) {
      return;
    }
    setExpandedReviewIds((prev) => {
      if (Object.keys(prev).length > 0) {
        return prev;
      }
      const next: Record<string, boolean> = {};
      let opened = 0;
      for (const item of completedResults) {
        if (!item.isCorrect && opened < 2) {
          next[item.questionId] = true;
          opened += 1;
        }
      }
      if (opened === 0 && completedResults[0]) {
        next[completedResults[0].questionId] = true;
      }
      return next;
    });
  }, [completedResults, isAlreadyCompleted]);

  // Warn before discarding unsaved quiz answers on back navigation
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (isAlreadyCompleted || answeredCount === 0 || !sessionId) {
        return;
      }
      event.preventDefault();
      Alert.alert(
        'Leave Quiz?',
        `You have ${answeredCount} unsaved answer${answeredCount === 1 ? '' : 's'}. Leave without submitting?`,
        [
          { text: 'Keep Answering', style: 'cancel' },
          {
            text: 'Leave Quiz',
            style: 'destructive',
            onPress: () => navigation.dispatch(event.data.action),
          },
        ],
      );
    });
    return unsubscribe;
  }, [answeredCount, isAlreadyCompleted, navigation, sessionId]);

  if (!sessionId) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <StatusBanner message="Invalid quiz session link." tone="error" />
        <Button label="Back to Study AI" onPress={goBackToSetup} />
      </Screen>
    );
  }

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

  const submitAnswersNow = async () => {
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

  const handleSubmit = () => {
    if (submitQuiz.isPending || isOffline || answeredCount === 0) {
      return;
    }
    if (questions.length > 0 && answeredCount < questions.length) {
      Alert.alert(
        'Submit Partial Quiz?',
        `You answered ${answeredCount} of ${questions.length} questions. Unanswered questions will be marked incorrect.`,
        [
          { text: 'Keep Answering', style: 'cancel' },
          {
            text: 'Submit Anyway',
            onPress: () => void submitAnswersNow(),
          },
        ],
      );
      return;
    }
    void submitAnswersNow();
  };

  if (isLoading) {
    return (
      <Screen>
        <View style={styles.loadingWrap}>
          <SkeletonBox width="100%" height={92} borderRadius={radii.lg} />
          <View style={styles.card}>
            <SkeletonBox width="42%" height={14} borderRadius={radii.sm} />
            <SkeletonBox width="95%" height={22} borderRadius={radii.sm} />
            <SkeletonBox width="100%" height={54} borderRadius={radii.md} />
            <SkeletonBox width="100%" height={54} borderRadius={radii.md} />
            <SkeletonBox width="100%" height={54} borderRadius={radii.md} />
            <SkeletonBox width="100%" height={54} borderRadius={radii.md} />
          </View>
          <Text style={styles.loadingCaption}>
            Synthesizing 10 comprehension questions from your session...
          </Text>
          <Button
            label="Back to Study AI"
            variant="ghost"
            onPress={goBackToSetup}
          />
        </View>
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

  if (isAlreadyCompleted) {
    const resultTotal =
      result?.totalQuestions ??
      (completedResults.length > 0 ? completedResults.length : totalQuestions);
    const numericScore = completedScore ?? 0;
    const scorePct =
      resultTotal > 0 ? Math.round((numericScore / resultTotal) * 100) : 0;
    const reviewCount = Math.max(0, resultTotal - numericScore);

    const allExpanded =
      completedResults.length > 0 &&
      completedResults.every((item) => expandedReviewIds[item.questionId]);

    const toggleExpandAll = () => {
      const next: Record<string, boolean> = {};
      for (const item of completedResults) {
        next[item.questionId] = !allExpanded;
      }
      setExpandedReviewIds(next);
    };

    return (
      <>
        <Screen>
          {/* Obsidian Hero Quiz Summary Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroTagPill}>
                <View style={styles.heroLiveDot} />
                <Text style={styles.heroTagText}>Quiz Complete</Text>
              </View>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Done"
                onPress={goBackToSetup}
                scaleTo={0.95}
                style={styles.heroDonePill}
              >
                <Text style={styles.heroDoneText}>Done</Text>
              </PressableScale>
            </View>

            <View style={styles.scoreCenterBlock}>
              <Text style={styles.scoreEyebrow} accessibilityRole="header">
                COMPREHENSION SCORE
              </Text>
              <Text style={[styles.scoreHero, tabularNums]}>
                {numericScore}{' '}
                <Text style={styles.scoreDenom}>/ {resultTotal}</Text>
              </Text>
              <Text style={styles.summaryVerdict}>
                {scorePct >= 80
                  ? 'Strong mastery across your covered material.'
                  : scorePct >= 50
                    ? 'Solid foundation — revisit the flagged topics below.'
                    : 'Target the weak concepts below in your next focus sprint.'}
              </Text>
            </View>

            <View style={styles.heroBentoRow}>
              <View style={styles.heroBentoItem}>
                <Text style={styles.heroBentoLabel}>Accuracy</Text>
                <Text style={[styles.heroBentoAccent, tabularNums]}>
                  {scorePct}%
                </Text>
              </View>
              <View style={styles.heroBentoDivider} />
              <View style={styles.heroBentoItem}>
                <Text style={styles.heroBentoLabel}>Correct</Text>
                <Text style={[styles.heroBentoValue, tabularNums]}>
                  {numericScore}
                </Text>
              </View>
              <View style={styles.heroBentoDivider} />
              <View style={styles.heroBentoItem}>
                <Text style={styles.heroBentoLabel}>To Review</Text>
                <Text
                  style={[
                    styles.heroBentoValue,
                    tabularNums,
                    reviewCount > 0 && styles.heroBentoWarm,
                  ]}
                >
                  {reviewCount}
                </Text>
              </View>
            </View>

            {completedWeakAreas.length > 0 ? (
              <View style={styles.weakSection}>
                <Text style={styles.weakHeading}>FOCUS AREAS TO REVIEW</Text>
                <View style={styles.weakChipRow}>
                  {completedWeakAreas.map((area) => (
                    <View key={area} style={styles.weakPill}>
                      <Text style={styles.weakPillText}>{area}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <View style={styles.masteryPill}>
                <Text style={styles.masteryPillText}>
                  All covered concepts passed cleanly
                </Text>
              </View>
            )}

            <Button
              label="Ask AI Tutor About This Session"
              onPress={tutor.openTutor}
            />
          </View>

          <View style={styles.reviewHeaderRow}>
            <Text style={styles.reviewEyebrow}>QUESTION BREAKDOWN</Text>
            {completedResults.length > 0 ? (
              <PressableScale
                accessibilityLabel={
                  allExpanded ? 'Collapse all questions' : 'Expand all questions'
                }
                hitSlop={8}
                onPress={toggleExpandAll}
                style={styles.expandAllChip}
              >
                <Text style={styles.expandAllText}>
                  {allExpanded ? 'Collapse All' : 'Expand All'}
                </Text>
              </PressableScale>
            ) : null}
          </View>

          {completedResults.map((item, idx) => {
            const isExpanded = Boolean(expandedReviewIds[item.questionId]);
            return (
              <View
                key={item.questionId}
                style={[
                  styles.reviewCard,
                  item.isCorrect ? styles.reviewCardPass : styles.reviewCardFlag,
                ]}
              >
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`Question ${idx + 1}, ${item.isCorrect ? 'Correct' : 'Needs Review'}`}
                  accessibilityState={{ expanded: isExpanded }}
                  onPress={() =>
                    setExpandedReviewIds((prev) => ({
                      ...prev,
                      [item.questionId]: !isExpanded,
                    }))
                  }
                  scaleTo={0.99}
                  style={styles.reviewCardTop}
                >
                  <View style={styles.reviewBadgesRow}>
                    <Text style={[styles.reviewNumber, tabularNums]}>
                      Q{idx + 1} · {formatStudyPlainText(item.topicTag)}
                    </Text>
                    <View
                      style={[
                        styles.resultChip,
                        item.isCorrect
                          ? styles.resultChipPass
                          : styles.resultChipFlag,
                      ]}
                    >
                      <Text
                        style={[
                          styles.resultChipText,
                          item.isCorrect
                            ? styles.resultChipTextPass
                            : styles.resultChipTextFlag,
                        ]}
                      >
                        {item.isCorrect ? 'Correct' : 'Needs Review'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.reviewPromptRow}>
                    <Text
                      style={styles.reviewPrompt}
                      numberOfLines={isExpanded ? undefined : 2}
                      ellipsizeMode="tail"
                    >
                      {formatStudyPlainText(item.prompt)}
                    </Text>
                    <Text style={styles.chevron}>{isExpanded ? '−' : '+'}</Text>
                  </View>
                </PressableScale>

                {isExpanded ? (
                  <View style={styles.reviewExpandedBody}>
                    <View style={styles.answerCompareBox}>
                      <Text style={styles.answerRow}>
                        <Text style={styles.answerLabel}>Your answer: </Text>
                        {item.userAnswer || 'No response'}
                      </Text>
                      {!item.isCorrect ? (
                        <Text style={styles.answerRow}>
                          <Text style={styles.answerLabel}>Expected: </Text>
                          {formatStudyPlainText(item.correctAnswer)}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.explanationText}>
                      {formatStudyPlainText(item.explanation)}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}

          <Button
            label="Back to Study AI"
            variant="secondary"
            onPress={goBackToSetup}
            style={styles.doneButton}
          />
        </Screen>

        <StudyTutorModal
          visible={tutor.visible}
          contextTitle={tutor.contextTitle}
          sourceFileName={tutor.sourceFileName}
          messages={tutor.messages}
          loadingHistory={tutor.loadingHistory}
          prompt={tutor.prompt}
          onChangePrompt={tutor.setPrompt}
          onSend={() => void tutor.sendPrompt()}
          onNewTopic={tutor.startNewTopic}
          onClose={tutor.closeTutor}
          sending={tutor.sending}
          attachingDocument={tutor.attachingDocument}
          canAttachDocument={tutor.canAttachDocument}
          onAttachDocument={tutor.attachDocument}
          onClearDocument={tutor.clearAttachedDocument}
          isOffline={isOffline}
          error={tutor.error}
        />
      </>
    );
  }

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const animatedOpacity = cardSlideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.65, 1],
  });
  const animatedTranslateX = cardSlideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 0],
  });

  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const shortText = currentAnswer?.textAnswer ?? '';
  const wordCount = countWords(shortText);
  const isLastQuestion = clampedIndex >= questions.length - 1;

  return (
    <Screen>
      {/* Compact Obsidian Active Quiz Header */}
      <View style={styles.quizHeaderCard}>
        <View style={styles.quizHeaderTop}>
          <View style={styles.headerCopy}>
            <Text
              style={[styles.quizHeadline, tabularNums]}
              accessibilityRole="header"
            >
              Question {clampedIndex + 1} / {questions.length || 10}
            </Text>
            <Text style={[styles.quizSubline, tabularNums]}>
              {answeredCount} of {questions.length || 10} answered
            </Text>
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Exit quiz"
            onPress={goBackToSetup}
            scaleTo={0.95}
            style={styles.heroDonePill}
          >
            <Text style={styles.heroDoneText}>Exit</Text>
          </PressableScale>
        </View>

        <View style={styles.progressTrack}>
          <Animated.View
            style={[styles.progressFill, { width: progressWidth }]}
          />
        </View>
      </View>

      <View style={styles.dotNavRow}>
        {questions.map((q, idx) => {
          const entry = answers[q.id];
          const isAnswered =
            q.type === 'mcq'
              ? typeof entry?.selectedOptionIndex === 'number'
              : Boolean(entry?.textAnswer?.trim());
          const isCurrent = idx === clampedIndex;
          return (
            <PressableScale
              key={q.id}
              accessibilityLabel={`Jump to question ${idx + 1}`}
              hitSlop={6}
              onPress={() => setActiveIndex(idx)}
              scaleTo={0.94}
              style={[
                styles.stepDot,
                isAnswered && styles.stepDotAnswered,
                isCurrent && styles.stepDotCurrent,
              ]}
            >
              <Text
                style={[
                  styles.stepDotText,
                  tabularNums,
                  isAnswered && styles.stepDotTextAnswered,
                  isCurrent && styles.stepDotTextCurrent,
                ]}
              >
                {idx + 1}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {submitError ? (
        <StatusBanner message={submitError} tone="error" />
      ) : null}

      {currentQuestion ? (
        <Animated.View
          style={[
            styles.card,
            {
              opacity: animatedOpacity,
              transform: [{ translateX: animatedTranslateX }],
            },
          ]}
        >
          <View style={styles.questionTagsRow}>
            <View style={styles.topicTagPill}>
              <Text style={styles.topicTagText}>
                {formatStudyPlainText(currentQuestion.topicTag)}
              </Text>
            </View>
            <Text style={styles.questionKind}>
              {currentQuestion.type === 'mcq'
                ? 'Multiple Choice'
                : 'Short Concept'}
            </Text>
          </View>

          <Text style={styles.questionPrompt}>
            {formatStudyPlainText(currentQuestion.prompt)}
          </Text>

          {currentQuestion.type === 'mcq' ? (
            <View style={styles.optionsList} accessibilityRole="radiogroup">
              {currentQuestion.options.map((option, optIdx) => {
                const formattedOption = formatStudyPlainText(option);
                const selected = currentAnswer?.selectedOptionIndex === optIdx;
                const letter = String.fromCharCode(65 + optIdx);
                return (
                  <PressableScale
                    key={`${currentQuestion.id}-${optIdx}`}
                    accessibilityRole="radio"
                    accessibilityLabel={`Option ${letter}: ${formattedOption}`}
                    accessibilityState={{ selected }}
                    onPress={() =>
                      handleSelectOption(currentQuestion.id, optIdx)
                    }
                    scaleTo={0.98}
                    style={[
                      styles.optionCard,
                      selected && styles.optionCardSelected,
                    ]}
                  >
                    <View
                      style={[
                        styles.letterBadge,
                        selected && styles.letterBadgeSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.letterText,
                          selected && styles.letterTextSelected,
                        ]}
                      >
                        {letter}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.optionText,
                        selected && styles.optionTextSelected,
                      ]}
                    >
                      {formattedOption}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          ) : (
            <View style={styles.writingCard}>
              <TextInput
                accessibilityLabel={`Short answer for question ${clampedIndex + 1}`}
                style={styles.shortInput}
                multiline
                textAlignVertical="top"
                selectionColor={colors.primaryText}
                placeholder="Write a clear, concise explanation in your own words..."
                placeholderTextColor={colors.textMuted}
                keyboardAppearance={isDark ? 'dark' : 'light'}
                value={shortText}
                onChangeText={(text) =>
                  handleTextAnswer(currentQuestion.id, text)
                }
                maxLength={1000}
              />
              <View style={styles.writingFooter}>
                <Text style={styles.writingCue}>Focus on key mechanism</Text>
                <Text style={[styles.writingCounter, tabularNums]}>
                  {wordCount} words · {shortText.length}/1000
                </Text>
              </View>
            </View>
          )}
        </Animated.View>
      ) : null}

      <View style={styles.navFooter}>
        <Button
          label="Previous"
          variant="secondary"
          disabled={clampedIndex === 0}
          onPress={() => setActiveIndex((idx) => Math.max(0, idx - 1))}
          style={styles.navButton}
        />

        {isLastQuestion ? (
          <Button
            label={isOffline ? 'Offline' : 'Submit Quiz'}
            loading={submitQuiz.isPending}
            disabled={isOffline || answeredCount === 0}
            onPress={handleSubmit}
            style={styles.navButton}
          />
        ) : (
          <Button
            label="Next Question"
            onPress={() =>
              setActiveIndex((idx) => Math.min(questions.length - 1, idx + 1))
            }
            style={styles.navButton}
          />
        )}
      </View>

      {!isLastQuestion && answeredCount > 0 ? (
        <Button
          label={`Submit Quiz Early (${answeredCount}/${totalQuestions})`}
          variant="ghost"
          loading={submitQuiz.isPending}
          disabled={isOffline}
          onPress={handleSubmit}
          style={styles.submitEarlyBtn}
        />
      ) : null}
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
    loadingWrap: {
      gap: spacing.lg,
      paddingTop: spacing.sm,
    },
    loadingCaption: {
      ...typography.body,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    quizHeaderCard: {
      backgroundColor: colors.timerCard,
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
      borderRadius: 20,
      padding: spacing.md,
      marginBottom: spacing.md,
      gap: spacing.md,
    },
    quizHeaderTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    headerCopy: {
      flex: 1,
      gap: 2,
    },
    quizHeadline: {
      ...typography.heading,
      fontSize: 18,
      color: colors.timerCardText,
    },
    quizSubline: {
      ...typography.caption,
      color: colors.timerCardLabel,
      fontWeight: '400',
    },
    progressTrack: {
      height: 6,
      borderRadius: radii.pill,
      backgroundColor: colors.timerCardBorder,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: radii.pill,
      backgroundColor: colors.timerCardAccent,
    },
    dotNavRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.md,
    },
    stepDot: {
      minWidth: 30,
      height: 30,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    stepDotAnswered: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    stepDotCurrent: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    stepDotText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    stepDotTextAnswered: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    stepDotTextCurrent: {
      color: colors.onPrimary,
      fontWeight: '700',
    },
    card: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.lg,
      gap: spacing.md,
    },
    questionTagsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    topicTagPill: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    topicTagText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    questionKind: {
      ...typography.caption,
      color: colors.textMuted,
    },
    questionPrompt: {
      ...typography.heading,
      fontSize: 17,
      lineHeight: 24,
      color: colors.text,
    },
    optionsList: {
      gap: spacing.sm,
    },
    optionCard: {
      minHeight: 54,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    optionCardSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
      borderWidth: 1.5,
    },
    letterBadge: {
      width: 28,
      height: 28,
      borderRadius: radii.sm,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    letterBadgeSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    letterText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    letterTextSelected: {
      color: colors.onPrimary,
    },
    optionText: {
      flex: 1,
      ...typography.body,
      lineHeight: 20,
      color: colors.text,
    },
    optionTextSelected: {
      fontWeight: '600',
      color: colors.text,
    },
    writingCard: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      overflow: 'hidden',
    },
    shortInput: {
      minHeight: 136,
      padding: spacing.md,
      fontSize: 15,
      lineHeight: 21,
      color: colors.text,
    },
    writingFooter: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    writingCue: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    writingCounter: {
      ...typography.caption,
      color: colors.textMuted,
    },
    navFooter: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    navButton: {
      flex: 1,
    },
    submitEarlyBtn: {
      marginTop: spacing.xs,
    },
    heroCard: {
      backgroundColor: colors.timerCard,
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
      borderRadius: 22,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      gap: spacing.md,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    heroTagPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    heroLiveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.timerCardAccent,
    },
    heroTagText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroDonePill: {
      minHeight: 34,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroDoneText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    scoreCenterBlock: {
      alignItems: 'center',
      gap: 4,
      paddingVertical: spacing.xs,
    },
    scoreEyebrow: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 1.1,
      color: colors.timerCardLabel,
    },
    scoreHero: {
      fontSize: 42,
      lineHeight: 48,
      fontWeight: '700',
      letterSpacing: -1,
      color: colors.timerCardText,
    },
    scoreDenom: {
      fontSize: 22,
      fontWeight: '500',
      color: colors.timerCardLabel,
    },
    summaryVerdict: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.timerCardLabel,
      textAlign: 'center',
    },
    heroBentoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.timerCardBorder,
      paddingVertical: spacing.md,
    },
    heroBentoItem: {
      flex: 1,
      alignItems: 'center',
      gap: 2,
    },
    heroBentoDivider: {
      width: 1,
      height: 26,
      backgroundColor: colors.timerCardBorder,
    },
    heroBentoLabel: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.timerCardLabel,
    },
    heroBentoValue: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    heroBentoAccent: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroBentoWarm: {
      color: colors.videoTileAccentWarm,
    },
    weakSection: {
      gap: spacing.sm,
    },
    weakHeading: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.videoTileAccentWarm,
    },
    weakChipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    weakPill: {
      backgroundColor: colors.videoTileWarmBg,
      borderWidth: 1,
      borderColor: colors.videoTileWarmBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    weakPillText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.videoTileAccentWarm,
    },
    masteryPill: {
      alignSelf: 'center',
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    masteryPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    reviewHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    reviewEyebrow: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.textSecondary,
    },
    expandAllChip: {
      minHeight: 32,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    expandAllText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primaryText,
    },
    reviewCard: {
      ...hairline.card(colors),
      marginBottom: spacing.md,
      overflow: 'hidden',
    },
    reviewCardPass: {
      borderLeftWidth: 3.5,
      borderLeftColor: colors.success,
    },
    reviewCardFlag: {
      borderLeftWidth: 3.5,
      borderLeftColor: colors.accent,
    },
    reviewCardTop: {
      padding: spacing.md,
      gap: spacing.sm,
    },
    reviewBadgesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    reviewNumber: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    resultChip: {
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderWidth: 1,
    },
    resultChipPass: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    resultChipFlag: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    resultChipText: {
      fontSize: 11,
      fontWeight: '700',
    },
    resultChipTextPass: {
      color: colors.successText,
    },
    resultChipTextFlag: {
      color: colors.accentText,
    },
    reviewPromptRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    reviewPrompt: {
      flex: 1,
      ...typography.subheading,
      fontSize: 14,
      lineHeight: 20,
      color: colors.text,
    },
    chevron: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.textMuted,
      paddingHorizontal: spacing.xs,
    },
    reviewExpandedBody: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      padding: spacing.md,
      gap: spacing.sm,
    },
    answerCompareBox: {
      gap: 4,
    },
    answerRow: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.text,
    },
    answerLabel: {
      fontWeight: '700',
      color: colors.textSecondary,
    },
    explanationText: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
    },
    doneButton: {
      marginTop: spacing.sm,
    },
  });