import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  PressableScale,
  radii,
  SkeletonBox,
  spacing,
  StatusBanner,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import { formatTutorProseSegment } from '../utils/formatStudyText';
import type { TutorChatMessage } from '../types';

interface StudyTutorModalProps {
  visible: boolean;
  contextTitle?: string;
  sourceFileName?: string;
  messages: TutorChatMessage[];
  loadingHistory?: boolean;
  prompt: string;
  onChangePrompt: (value: string) => void;
  onSend: () => void;
  onNewTopic: () => void;
  onClose: () => void;
  sending: boolean;
  attachingDocument?: boolean;
  canAttachDocument?: boolean;
  onAttachDocument?: () => void;
  onClearDocument?: () => void;
  isOffline: boolean;
  error: string | null;
}

const QUICK_PROMPTS = [
  'Explain the core fundamentals simply',
  'Give me a concrete worked example',
  'Summarize the key exam takeaways',
] as const;

function TypingDots({ color }: { color: string }) {
  const dotA = useRef(new Animated.Value(0.3)).current;
  const dotB = useRef(new Animated.Value(0.3)).current;
  const dotC = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const createPulse = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: 380,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.25,
            duration: 380,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(240),
        ]),
      );

    const a = createPulse(dotA, 0);
    const b = createPulse(dotB, 140);
    const c = createPulse(dotC, 280);
    a.start();
    b.start();
    c.start();
    return () => {
      a.stop();
      b.stop();
      c.stop();
    };
  }, [dotA, dotB, dotC]);

  return (
    <View style={dotStyles.row}>
      <Animated.View
        style={[dotStyles.dot, { backgroundColor: color, opacity: dotA }]}
      />
      <Animated.View
        style={[dotStyles.dot, { backgroundColor: color, opacity: dotB }]}
      />
      <Animated.View
        style={[dotStyles.dot, { backgroundColor: color, opacity: dotC }]}
      />
    </View>
  );
}

const dotStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});

function FormattedMessageBody({
  content,
  isUser,
  styles,
}: {
  content: string;
  isUser: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  // Split fenced code blocks cleanly so code & concepts read legibly
  const segments = content.split(/```(?:[a-zA-Z0-9_-]*\n)?([\s\S]*?)```/g);

  return (
    <View style={styles.formattedStack}>
      {segments.map((segment, index) => {
        const isCodeBlock = index % 2 === 1;
        const trimmed = segment.trim();
        if (!trimmed) {
          return null;
        }
        if (isCodeBlock) {
          return (
            <View
              key={`code-${index}`}
              style={[styles.codeBlock, isUser && styles.codeBlockUser]}
            >
              <Text style={[styles.codeText, isUser && styles.codeTextUser]}>
                {trimmed}
              </Text>
            </View>
          );
        }

        const formattedProse = isUser
          ? segment
          : formatTutorProseSegment(segment);
        if (!formattedProse.trim()) {
          return null;
        }

        const inlineParts = formattedProse.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
        return (
          <Text
            key={`txt-${index}`}
            style={[styles.bubbleText, isUser && styles.bubbleUserText]}
          >
            {inlineParts.map((part, pIdx) => {
              if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
                return (
                  <Text
                    key={`ic-${pIdx}`}
                    style={[
                      styles.inlineCode,
                      isUser && styles.inlineCodeUser,
                    ]}
                  >
                    {part.slice(1, -1)}
                  </Text>
                );
              }
              if (
                part.startsWith('**') &&
                part.endsWith('**') &&
                part.length > 4
              ) {
                return (
                  <Text key={`b-${pIdx}`} style={styles.boldText}>
                    {part.slice(2, -2)}
                  </Text>
                );
              }
              return <React.Fragment key={`t-${pIdx}`}>{part}</React.Fragment>;
            })}
          </Text>
        );
      })}
    </View>
  );
}

/**
 * Obsidian studio bottom-sheet AI Tutor modal with quick prompt starters,
 * terminal-styled code blocks, staggered typing indicator, and smooth keyboard avoidance.
 */
export function StudyTutorModal({
  visible,
  contextTitle,
  sourceFileName,
  messages,
  loadingHistory = false,
  prompt,
  onChangePrompt,
  onSend,
  onNewTopic,
  onClose,
  sending,
  attachingDocument = false,
  canAttachDocument = true,
  onAttachDocument,
  onClearDocument,
  isOffline,
  error,
}: StudyTutorModalProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  const isBusy = sending || attachingDocument;
  const canNewTopic =
    !isBusy &&
    (messages.length > 0 || Boolean(contextTitle) || Boolean(sourceFileName));
  const canAttach =
    Boolean(onAttachDocument) && canAttachDocument && !isOffline && !isBusy;
  const canSend = Boolean(prompt.trim()) && !isOffline && !isBusy;

  useEffect(() => {
    if (visible && (messages.length > 0 || sending)) {
      const timer = setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [messages.length, sending, visible]);

  const handleSubmitEditing = () => {
    if (canSend) {
      onSend();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel="Close AI Tutor sheet"
          onPress={onClose}
          style={styles.backdropDismissArea}
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sheetContainer}
        >
          <View
            style={[
              styles.sheet,
              {
                paddingBottom: Math.max(insets.bottom, spacing.md),
                paddingLeft: insets.left,
                paddingRight: insets.right,
              },
            ]}
          >
            {/* Obsidian Studio Sheet Header */}
            <View style={styles.headerShell}>
              <View style={styles.handleRow}>
                <View style={styles.handle} />
              </View>

              <View style={styles.header}>
                <View style={styles.headerMeta}>
                  <View style={styles.titleRow}>
                    <View style={styles.aiLiveDot} />
                    <Text
                      style={styles.title}
                      accessibilityRole="header"
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      Study AI Tutor
                    </Text>
                  </View>
                  <Text
                    style={styles.subtitle}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {contextTitle
                      ? `Context · ${contextTitle}`
                      : 'Multi-turn thread · Remembers context'}
                  </Text>
                </View>

                <View style={styles.headerActions}>
                  <PressableScale
                    accessibilityLabel="Start new topic thread"
                    disabled={!canNewTopic}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    onPress={onNewTopic}
                    style={[
                      styles.newTopicPill,
                      !canNewTopic && styles.headerActionDisabled,
                    ]}
                  >
                    <Text style={styles.newTopicText}>New</Text>
                  </PressableScale>
                  <PressableScale
                    accessibilityLabel="Close tutor"
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    onPress={onClose}
                    style={styles.closePill}
                  >
                    <Text style={styles.closeText}>Done</Text>
                  </PressableScale>
                </View>
              </View>
            </View>

            {isOffline ? (
              <View style={styles.offlineBanner}>
                <Text style={styles.offlineBannerText}>
                  Offline · Cached messages remain readable. Reconnect to ask
                  new questions.
                </Text>
              </View>
            ) : null}

            {error ? (
              <View style={styles.errorWrap}>
                <StatusBanner message={error} tone="error" />
              </View>
            ) : null}

            <ScrollView
              ref={scrollRef}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.messagesContent}
              onContentSizeChange={() => {
                if (visible && (messages.length > 0 || sending)) {
                  scrollRef.current?.scrollToEnd({ animated: true });
                }
              }}
              showsVerticalScrollIndicator={false}
            >
              {loadingHistory ? (
                <View style={styles.skeletonStack}>
                  <SkeletonBox height={72} borderRadius={radii.lg} />
                  <SkeletonBox width="78%" height={56} borderRadius={radii.lg} />
                </View>
              ) : messages.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyBadge}>
                    <View style={styles.aiLiveDot} />
                    <Text style={styles.emptyBadgeText}>
                      {sourceFileName ? 'DOCUMENT GROUNDED' : 'FOCUS TUTOR'}
                    </Text>
                  </View>
                  <Text style={styles.emptyTitle}>
                    {sourceFileName
                      ? 'Ask doubts from your document'
                      : contextTitle
                        ? 'Ask doubts from your study session'
                        : 'Clear doubts without leaving focus'}
                  </Text>
                  <Text style={styles.emptyBody}>
                    {sourceFileName
                      ? `Grounded in ${sourceFileName}. Ask for explanations, worked examples, or section breakdowns.`
                      : 'Ask follow-ups like "fundamentals", "worked example", or "explain step 2"—tap New above when switching subjects.'}
                  </Text>

                  {!isOffline && !isBusy ? (
                    <View style={styles.quickPromptsWrap}>
                      {QUICK_PROMPTS.map((suggestion) => (
                        <PressableScale
                          key={suggestion}
                          accessibilityRole="button"
                          accessibilityLabel={`Use prompt: ${suggestion}`}
                          onPress={() => onChangePrompt(suggestion)}
                          scaleTo={0.97}
                          style={styles.quickPromptChip}
                        >
                          <Text style={styles.quickPromptText}>
                            {suggestion}
                          </Text>
                        </PressableScale>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <View
                      key={msg.id}
                      style={[
                        styles.bubble,
                        isUser ? styles.userBubble : styles.assistantBubble,
                      ]}
                    >
                      <View style={styles.roleRow}>
                        {!isUser ? <View style={styles.assistantDot} /> : null}
                        <Text
                          style={[
                            styles.roleLabel,
                            isUser && styles.userRoleLabel,
                          ]}
                        >
                          {isUser ? 'You' : 'StudySync AI'}
                        </Text>
                      </View>
                      <FormattedMessageBody
                        content={msg.content}
                        isUser={isUser}
                        styles={styles}
                      />
                    </View>
                  );
                })
              )}

              {sending ? (
                <View style={[styles.bubble, styles.assistantBubble]}>
                  <View style={styles.roleRow}>
                    <View style={styles.assistantDot} />
                    <Text style={styles.roleLabel}>StudySync AI</Text>
                  </View>
                  <TypingDots color={colors.primaryText} />
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.composerWrap}>
              {onAttachDocument || sourceFileName ? (
                <View style={styles.composerToolbar}>
                  {onAttachDocument ? (
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityLabel={
                        attachingDocument
                          ? 'Uploading and reading study document'
                          : sourceFileName
                            ? 'Switch attached document'
                            : 'Attach PDF, TXT, or MD document'
                      }
                      disabled={!canAttach}
                      onPress={onAttachDocument}
                      style={[
                        styles.attachPill,
                        !canAttach && styles.headerActionDisabled,
                      ]}
                    >
                      {attachingDocument ? (
                        <ActivityIndicator
                          size="small"
                          color={colors.primaryText}
                        />
                      ) : (
                        <View
                          style={styles.docPlusGlyph}
                          accessibilityElementsHidden
                        >
                          <View style={styles.docGlyph}>
                            <View style={styles.docLineLong} />
                            <View style={styles.docLineShort} />
                          </View>
                          <View style={styles.plusDot}>
                            <View style={styles.plusBarH} />
                            <View style={styles.plusBarV} />
                          </View>
                        </View>
                      )}
                      <Text style={styles.attachPillText} numberOfLines={1}>
                        {attachingDocument
                          ? 'Reading...'
                          : sourceFileName
                            ? 'Switch Doc'
                            : 'Attach File'}
                      </Text>
                    </PressableScale>
                  ) : null}

                  {sourceFileName ? (
                    <View
                      style={styles.attachedChip}
                      accessibilityLabel={`Active uploaded document ${sourceFileName}`}
                    >
                      <View
                        style={styles.docGlyph}
                        accessibilityElementsHidden
                      >
                        <View style={styles.docLineLong} />
                        <View style={styles.docLineShort} />
                      </View>
                      <Text
                        style={styles.attachedChipText}
                        numberOfLines={1}
                        ellipsizeMode="middle"
                      >
                        {sourceFileName}
                      </Text>
                      <PressableScale
                        accessibilityRole="button"
                        accessibilityLabel="Clear attached document and start new topic"
                        disabled={isBusy}
                        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                        onPress={onClearDocument ?? onNewTopic}
                        style={[
                          styles.chipClearBtn,
                          isBusy && styles.headerActionDisabled,
                        ]}
                      >
                        <View
                          style={styles.closeGlyph}
                          accessibilityElementsHidden
                        >
                          <View
                            style={[
                              styles.closeGlyphBar,
                              styles.closeGlyphBarA,
                            ]}
                          />
                          <View
                            style={[
                              styles.closeGlyphBar,
                              styles.closeGlyphBarB,
                            ]}
                          />
                        </View>
                      </PressableScale>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.inputRow}>
                <TextInput
                  accessibilityLabel="Ask AI Study Tutor"
                  style={[styles.input, isOffline && styles.inputDisabled]}
                  editable={!isOffline && !isBusy}
                  value={prompt}
                  onChangeText={onChangePrompt}
                  selectionColor={colors.primaryText}
                  placeholder={
                    isOffline
                      ? 'Offline · Reconnect to ask tutor'
                      : attachingDocument
                        ? 'Reading uploaded document...'
                        : sending
                          ? 'Waiting for tutor reply...'
                          : sourceFileName
                            ? 'Ask a doubt from your document...'
                            : 'Ask a concept, follow-up, or code question...'
                  }
                  placeholderTextColor={colors.textMuted}
                  keyboardAppearance={isDark ? 'dark' : 'light'}
                  maxLength={4000}
                  onSubmitEditing={handleSubmitEditing}
                  returnKeyType="send"
                />
                <Button
                  label="Ask"
                  loading={sending}
                  disabled={!canSend}
                  onPress={onSend}
                  style={styles.sendBtn}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.modalScrim,
      justifyContent: 'flex-end',
    },
    backdropDismissArea: {
      flex: 1,
    },
    sheetContainer: {
      maxHeight: '90%',
      minHeight: '58%',
      justifyContent: 'flex-end',
    },
    sheet: {
      flex: 1,
      backgroundColor: colors.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderTopWidth: 1,
      borderColor: colors.timerCardBorder,
      overflow: 'hidden',
    },
    headerShell: {
      backgroundColor: colors.timerCard,
      borderBottomWidth: 1,
      borderBottomColor: colors.timerCardBorder,
    },
    handleRow: {
      alignItems: 'center',
      paddingTop: spacing.sm,
      paddingBottom: 2,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.timerCardBorder,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xs,
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    headerMeta: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    aiLiveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.timerCardAccent,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    title: {
      ...typography.heading,
      fontSize: 16,
      color: colors.timerCardText,
    },
    subtitle: {
      ...typography.caption,
      color: colors.timerCardLabel,
      fontWeight: '400',
    },
    newTopicPill: {
      minHeight: 36,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    newTopicText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    headerActionDisabled: {
      opacity: 0.42,
    },
    closePill: {
      minHeight: 36,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    docGlyph: {
      width: 11,
      height: 13,
      borderRadius: 2,
      borderWidth: 1.25,
      borderColor: colors.primaryText,
      paddingHorizontal: 1.5,
      justifyContent: 'center',
      gap: 2,
    },
    docLineLong: {
      width: '100%',
      height: 1.25,
      borderRadius: 1,
      backgroundColor: colors.primaryText,
    },
    docLineShort: {
      width: '65%',
      height: 1.25,
      borderRadius: 1,
      backgroundColor: colors.primaryText,
    },
    docPlusGlyph: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 2,
    },
    plusDot: {
      width: 7,
      height: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plusBarH: {
      position: 'absolute',
      width: 7,
      height: 1.5,
      borderRadius: 1,
      backgroundColor: colors.primaryText,
    },
    plusBarV: {
      position: 'absolute',
      width: 1.5,
      height: 7,
      borderRadius: 1,
      backgroundColor: colors.primaryText,
    },
    errorWrap: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    offlineBanner: {
      marginHorizontal: spacing.lg,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.warningBorder,
      backgroundColor: colors.warningSoft,
    },
    offlineBannerText: {
      ...typography.caption,
      color: colors.warningText,
      fontWeight: '500',
    },
    skeletonStack: {
      gap: spacing.md,
    },
    messagesContent: {
      padding: spacing.lg,
      gap: spacing.md,
      flexGrow: 1,
    },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    emptyBadge: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    emptyBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: colors.primaryText,
    },
    emptyTitle: {
      ...typography.subheading,
      fontSize: 16,
      color: colors.text,
    },
    emptyBody: {
      ...typography.body,
      color: colors.textSecondary,
    },
    quickPromptsWrap: {
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
    quickPromptChip: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    quickPromptText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.primaryText,
    },
    bubble: {
      borderRadius: radii.lg,
      padding: spacing.md,
      borderWidth: 1,
    },
    userBubble: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
      borderBottomRightRadius: 4,
      alignSelf: 'flex-end',
      maxWidth: '86%',
    },
    assistantBubble: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderBottomLeftRadius: 4,
      alignSelf: 'flex-start',
      maxWidth: '94%',
    },
    roleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginBottom: spacing.xs,
    },
    assistantDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.primaryText,
    },
    roleLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
      letterSpacing: 0.2,
    },
    userRoleLabel: {
      color: colors.onPrimary,
      opacity: 0.88,
    },
    formattedStack: {
      gap: spacing.xs,
    },
    bubbleText: {
      ...typography.body,
      fontSize: 14,
      lineHeight: 21,
      color: colors.text,
    },
    bubbleUserText: {
      color: colors.onPrimary,
    },
    boldText: {
      fontWeight: '700',
    },
    inlineCode: {
      fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
      fontSize: 13,
      backgroundColor: colors.surfaceMuted,
      color: colors.primaryText,
    },
    inlineCodeUser: {
      backgroundColor: colors.primaryPressed,
      color: colors.onPrimary,
    },
    codeBlock: {
      backgroundColor: colors.timerCard,
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
      borderRadius: radii.md,
      padding: spacing.md,
      marginVertical: spacing.xs,
    },
    codeBlockUser: {
      backgroundColor: colors.primaryPressed,
      borderColor: colors.primaryBorder,
    },
    codeText: {
      fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
      fontSize: 12.5,
      lineHeight: 18,
      color: colors.timerCardText,
    },
    codeTextUser: {
      color: colors.onPrimary,
    },
    composerWrap: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    composerToolbar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    attachPill: {
      minHeight: 38,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    attachPillText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.primaryText,
    },
    attachedChip: {
      minHeight: 38,
      maxWidth: '100%',
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingLeft: spacing.md,
      paddingRight: 2,
      borderRadius: radii.pill,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    attachedChipText: {
      ...typography.caption,
      flexShrink: 1,
      fontWeight: '600',
      color: colors.primaryText,
    },
    chipClearBtn: {
      minWidth: 36,
      minHeight: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeGlyph: {
      width: 14,
      height: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeGlyphBar: {
      position: 'absolute',
      width: 11,
      height: 1.5,
      borderRadius: 1,
      backgroundColor: colors.primaryText,
    },
    closeGlyphBarA: {
      transform: [{ rotate: '45deg' }],
    },
    closeGlyphBarB: {
      transform: [{ rotate: '-45deg' }],
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    input: {
      flex: 1,
      minHeight: 48,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.md,
      color: colors.text,
      fontSize: 15,
    },
    inputDisabled: {
      opacity: 0.6,
    },
    sendBtn: {
      minWidth: 74,
    },
  });