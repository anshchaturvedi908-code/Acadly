import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useUpdateAiTutorName } from '@features/auth';
import { aiTutorNameSchema, redactErrorForUser } from '@shared/security';
import {
  Button,
  hairline,
  Input,
  PressableScale,
  radii,
  spacing,
  StatusBanner,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import { useVoiceTutor } from '../hooks/useVoiceTutor';
import type { AskStudyTutorResponse } from '../types';

interface VoiceTutorCardProps {
  userId: string | null;
  aiTutorName?: string | null;
  isOffline: boolean;
  tutorBusy: boolean;
  askQuestion: (question: string) => Promise<AskStudyTutorResponse>;
}

export function VoiceTutorCard({
  userId,
  aiTutorName,
  isOffline,
  tutorBusy,
  askQuestion,
}: VoiceTutorCardProps) {
  const { isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const savedName = aiTutorName?.trim() || 'Anti-Gravity';
  const updateName = useUpdateAiTutorName(userId);
  const voice = useVoiceTutor({ aiTutorName: savedName, askQuestion });

  const [editorVisible, setEditorVisible] = useState(false);
  const [draftName, setDraftName] = useState(savedName);
  const [editError, setEditError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const statusText = voice.isSpeaking
    ? 'Speaking...'
    : voice.isEnabled && tutorBusy
      ? 'Thinking...'
      : voice.isAwake
        ? 'Awake - Ask your question'
        : voice.isListening
          ? 'Listening...'
          : voice.isStarting
            ? 'Requesting microphone permission...'
            : voice.isEnabled
              ? `Waiting for "${savedName}"`
              : 'Voice Tutor is off';

  const openEditor = () => {
    if (voice.isEnabled) {
      void voice.stopListening();
    }
    setDraftName(savedName);
    setEditError(null);
    setSavedNotice(false);
    setEditorVisible(true);
  };

  const saveName = async () => {
    setEditError(null);
    const parsed = aiTutorNameSchema.safeParse(draftName);
    if (!parsed.success) {
      setEditError(parsed.error.issues[0]?.message ?? 'Enter a valid tutor name.');
      return;
    }
    if (isOffline) {
      setEditError('Reconnect to save your tutor name.');
      return;
    }

    try {
      await updateName.mutateAsync(parsed.data);
      setEditorVisible(false);
      setSavedNotice(true);
    } catch (saveError) {
      setEditError(redactErrorForUser(saveError));
    }
  };

  const startDisabled =
    !voice.isEnabled &&
    (isOffline || !userId || tutorBusy || updateName.isPending);

  return (
    <>
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>VOICE TUTOR</Text>
            <Text style={styles.title} accessibilityRole="header">
              Wake-word listening
            </Text>
          </View>
          <PressableScale
            accessibilityLabel="Edit AI tutor wake-word"
            disabled={!userId || updateName.isPending}
            onPress={openEditor}
            style={styles.editButton}
          >
            <Text style={styles.editButtonText}>Edit name</Text>
          </PressableScale>
        </View>

        <Text style={styles.wakePhrase} numberOfLines={2}>
          {`Say "${savedName}" + your question`}
        </Text>

        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusDot,
              voice.isSpeaking
                ? styles.statusDotSpeaking
                : voice.isEnabled
                  ? styles.statusDotActive
                  : styles.statusDotIdle,
            ]}
          />
          <Text
            accessibilityLiveRegion="polite"
            style={styles.statusText}
            accessibilityLabel={`Voice Tutor status: ${statusText}`}
          >
            {statusText}
          </Text>
        </View>

        <PressableScale
          accessibilityRole="switch"
          accessibilityLabel={
            voice.isEnabled
              ? 'Turn off hands-free Voice Tutor'
              : 'Turn on hands-free Voice Tutor'
          }
          accessibilityState={{
            checked: voice.isEnabled,
            disabled: startDisabled,
          }}
          disabled={startDisabled}
          onPress={() => {
            if (voice.isEnabled) {
              void voice.stopListening();
            } else {
              void voice.startListening();
            }
          }}
          style={[
            styles.toggle,
            voice.isEnabled ? styles.toggleActive : styles.toggleIdle,
            startDisabled && styles.disabled,
          ]}
        >
          <View
            style={[
              styles.toggleThumb,
              voice.isEnabled && styles.toggleThumbActive,
            ]}
          />
          <Text
            style={[
              styles.toggleText,
              voice.isEnabled && styles.toggleTextActive,
            ]}
          >
            {voice.isEnabled ? 'Stop listening' : 'Start hands-free listening'}
          </Text>
        </PressableScale>

        {isOffline ? (
          <Text style={styles.helperText}>
            Offline - reconnect before starting or asking the tutor.
          </Text>
        ) : null}
        {voice.transcript ? (
          <View style={styles.transcriptCard}>
            <Text style={styles.transcriptLabel}>
              {voice.isAwake ? 'Listening for your question' : 'Transcript'}
            </Text>
            <Text style={styles.transcriptText} numberOfLines={3}>
              {voice.transcript}
            </Text>
          </View>
        ) : null}
        {voice.lastQuestion && voice.lastReply ? (
          <View style={styles.turnCard}>
            <Text style={styles.turnLabel}>You asked</Text>
            <Text style={styles.turnQuestion} numberOfLines={3}>
              {voice.lastQuestion}
            </Text>
            <Text style={styles.turnLabel}>{savedName}</Text>
            <Text style={styles.turnReply} numberOfLines={5}>
              {voice.lastReply}
            </Text>
            <Text style={styles.threadHint}>
              This exchange is also saved in your AI Tutor chat.
            </Text>
          </View>
        ) : null}
        {savedNotice ? (
          <Text style={styles.savedNotice}>Wake-word saved.</Text>
        ) : null}
        {voice.error ? <StatusBanner message={voice.error} /> : null}
      </View>

      <Modal
        visible={editorVisible}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setEditorVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityLabel="Close wake-word editor"
            onPress={() => setEditorVisible(false)}
            style={styles.backdropDismiss}
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalCenter}
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle} accessibilityRole="header">
                Customize your wake-word
              </Text>
              <Text style={styles.modalBody}>
                Say this name before your question to get the tutor's attention.
              </Text>
              <Input
                autoCapitalize="words"
                autoCorrect={false}
                error={editError}
                label="AI Tutor Name"
                maxLength={50}
                placeholder="Anti-Gravity"
                value={draftName}
                onChangeText={(value) => {
                  setDraftName(value);
                  setEditError(null);
                }}
                returnKeyType="done"
                onSubmitEditing={() => void saveName()}
                keyboardAppearance={isDark ? 'dark' : 'light'}
              />
              {isOffline ? (
                <StatusBanner
                  message="Reconnect to save your tutor name."
                  tone="error"
                />
              ) : null}
              <View style={styles.modalActions}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  disabled={updateName.isPending}
                  onPress={() => setEditorVisible(false)}
                  style={styles.modalAction}
                />
                <Button
                  label="Save"
                  loading={updateName.isPending}
                  disabled={isOffline || !userId}
                  onPress={() => void saveName()}
                  style={styles.modalAction}
                />
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.timerCard,
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
      borderRadius: 22,
      padding: spacing.lg,
      gap: spacing.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    headerCopy: {
      flex: 1,
      gap: 2,
    },
    eyebrow: {
      ...typography.caption,
      color: colors.timerCardAccent,
      fontWeight: '700',
      letterSpacing: 0.8,
    },
    title: {
      ...typography.subheading,
      color: colors.timerCardText,
      fontSize: 16,
    },
    editButton: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      backgroundColor: colors.videoTileSageBg,
    },
    editButtonText: {
      ...typography.caption,
      color: colors.timerCardAccent,
      fontWeight: '700',
    },
    wakePhrase: {
      ...typography.body,
      color: colors.timerCardLabel,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    statusDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
    },
    statusDotActive: {
      backgroundColor: colors.timerCardAccent,
    },
    statusDotSpeaking: {
      backgroundColor: colors.accent,
    },
    statusDotIdle: {
      backgroundColor: colors.textMuted,
    },
    statusText: {
      ...typography.caption,
      color: colors.timerCardText,
      fontWeight: '600',
    },
    toggle: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1,
    },
    toggleActive: {
      backgroundColor: colors.videoTileSageBg,
      borderColor: colors.videoTileSageBorder,
    },
    toggleIdle: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    toggleThumb: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: colors.onPrimary,
    },
    toggleThumbActive: {
      backgroundColor: colors.timerCardAccent,
    },
    toggleText: {
      ...typography.label,
      color: colors.onPrimary,
    },
    toggleTextActive: {
      color: colors.timerCardAccent,
    },
    disabled: {
      opacity: 0.56,
    },
    helperText: {
      ...typography.caption,
      color: colors.warningText,
    },
    transcriptCard: {
      padding: spacing.md,
      borderRadius: radii.md,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      gap: spacing.xs,
    },
    transcriptLabel: {
      ...typography.caption,
      color: colors.timerCardLabel,
      fontWeight: '700',
    },
    transcriptText: {
      ...typography.body,
      color: colors.timerCardText,
    },
    turnCard: {
      padding: spacing.md,
      borderRadius: radii.md,
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      gap: spacing.xs,
    },
    turnLabel: {
      ...typography.caption,
      color: colors.timerCardAccent,
      fontWeight: '700',
    },
    turnQuestion: {
      ...typography.body,
      color: colors.timerCardText,
      marginBottom: spacing.sm,
    },
    turnReply: {
      ...typography.body,
      color: colors.timerCardText,
    },
    threadHint: {
      ...typography.caption,
      color: colors.timerCardLabel,
      marginTop: spacing.xs,
    },
    savedNotice: {
      ...typography.caption,
      color: colors.successText,
      fontWeight: '600',
    },
    modalBackdrop: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.xl,
      backgroundColor: colors.modalScrim,
    },
    backdropDismiss: {
      ...StyleSheet.absoluteFillObject,
    },
    modalCenter: {
      justifyContent: 'center',
    },
    modalCard: {
      ...hairline.card(colors),
      padding: spacing.xl,
      backgroundColor: colors.timerCard,
      borderColor: colors.timerCardBorder,
      gap: spacing.md,
    },
    modalTitle: {
      ...typography.heading,
      color: colors.timerCardText,
    },
    modalBody: {
      ...typography.body,
      color: colors.timerCardLabel,
    },
    modalActions: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    modalAction: {
      flex: 1,
    },
  });
