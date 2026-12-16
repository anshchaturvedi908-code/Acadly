import React, { useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { redactErrorForUser } from '@shared/security';
import {
  Button,
  PressableScale,
  radii,
  spacing,
  StatusBanner,
  tabularNums,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import type { RoomChatMessage } from '../types';

interface RoomChatSheetProps {
  visible: boolean;
  messages: RoomChatMessage[];
  isConnected?: boolean;
  isOffline?: boolean;
  onClose: () => void;
  onSend: (text: string) => Promise<void>;
}

const QUICK_ROOM_NOTES = [
  'Starting a 25m silent sprint',
  'Taking a 5m break — back soon',
  'Deep focus mode (mic muted)',
] as const;

function formatSentTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Obsidian studio bottom-sheet room chat modal with live connection pill,
 * quick silent-table status chips, tabular timestamps, and keyboard avoidance.
 */
export function RoomChatSheet({
  visible,
  messages,
  isConnected = true,
  isOffline = false,
  onClose,
  onSend,
}: RoomChatSheetProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<RoomChatMessage>>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const canSend = isConnected && !isOffline;

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending || !canSend) {
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      await onSend(trimmed);
      setDraft('');
    } catch (err) {
      setSendError(redactErrorForUser(err));
    } finally {
      setSending(false);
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
          accessibilityLabel="Close room chat"
          onPress={onClose}
          style={styles.backdropDismiss}
        />

        <KeyboardAvoidingView
          style={styles.sheetOuter}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
                <View style={styles.dragHandle} />
              </View>

              <View style={styles.header}>
                <View style={styles.headerMeta}>
                  <View style={styles.titleRow}>
                    <View
                      style={[
                        styles.liveDot,
                        canSend ? styles.liveDotOnline : styles.liveDotOffline,
                      ]}
                    />
                    <Text style={styles.title} accessibilityRole="header">
                      Table Chat
                    </Text>
                    <View style={styles.countPill}>
                      <Text style={[styles.countPillText, tabularNums]}>
                        {messages.length}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.subtitle}>
                    Ephemeral session messages · Cleared on exit
                  </Text>
                </View>

                <PressableScale
                  accessibilityLabel="Close chat sheet"
                  hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
                  onPress={onClose}
                  style={styles.closePill}
                >
                  <Text style={styles.closeText}>Done</Text>
                </PressableScale>
              </View>
            </View>

            {sendError ? (
              <View style={styles.errorWrap}>
                <StatusBanner message={sendError} tone="error" />
              </View>
            ) : null}

            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() =>
                listRef.current?.scrollToEnd({ animated: true })
              }
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Quiet study table</Text>
                  <Text style={styles.emptyText}>
                    Drop a quick sprint goal or break update without turning on
                    your mic. Messages clear when you leave.
                  </Text>
                  {canSend ? (
                    <View style={styles.quickNotesWrap}>
                      {QUICK_ROOM_NOTES.map((note) => (
                        <PressableScale
                          key={note}
                          accessibilityRole="button"
                          accessibilityLabel={`Fill message: ${note}`}
                          onPress={() => setDraft(note)}
                          scaleTo={0.97}
                          style={styles.quickNoteChip}
                        >
                          <Text style={styles.quickNoteText}>{note}</Text>
                        </PressableScale>
                      ))}
                    </View>
                  ) : null}
                </View>
              }
              renderItem={({ item }) => (
                <View
                  style={[
                    styles.messageBubble,
                    item.isLocal ? styles.localBubble : styles.remoteBubble,
                  ]}
                >
                  <View style={styles.metaHeader}>
                    <Text
                      style={[
                        styles.senderName,
                        item.isLocal && styles.localSenderName,
                      ]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      {item.isLocal ? 'You' : item.senderDisplayName}
                    </Text>
                    <Text
                      style={[
                        styles.timestamp,
                        tabularNums,
                        item.isLocal && styles.localTimestamp,
                      ]}
                    >
                      {formatSentTime(item.sentAt)}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.messageText,
                      item.isLocal && styles.localMessageText,
                    ]}
                  >
                    {item.text}
                  </Text>
                </View>
              )}
            />

            <View style={styles.inputRow}>
              <TextInput
                accessibilityLabel="Room chat message"
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                selectionColor={colors.primaryText}
                placeholder={
                  isOffline
                    ? 'Offline · Reconnect to message'
                    : 'Share a focus goal or note...'
                }
                placeholderTextColor={colors.textMuted}
                keyboardAppearance={isDark ? 'dark' : 'light'}
                maxLength={1000}
                onSubmitEditing={() => void handleSend()}
                returnKeyType="send"
              />
              <Button
                label="Send"
                loading={sending}
                disabled={!draft.trim() || !canSend}
                onPress={() => void handleSend()}
                style={styles.sendBtn}
              />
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
    backdropDismiss: {
      flex: 1,
    },
    sheetOuter: {
      maxHeight: '88%',
      minHeight: '56%',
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
    dragHandle: {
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
      gap: 2,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    liveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    liveDotOnline: {
      backgroundColor: colors.timerCardAccent,
    },
    liveDotOffline: {
      backgroundColor: colors.timerCardLabel,
    },
    title: {
      ...typography.heading,
      fontSize: 16,
      color: colors.timerCardText,
    },
    countPill: {
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      borderRadius: radii.pill,
      paddingHorizontal: 7,
      paddingVertical: 1,
    },
    countPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.timerCardLabel,
    },
    subtitle: {
      ...typography.caption,
      color: colors.timerCardLabel,
      fontWeight: '400',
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
    errorWrap: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    listContent: {
      flexGrow: 1,
      padding: spacing.lg,
      gap: spacing.md,
    },
    emptyCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.lg,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    emptyTitle: {
      ...typography.subheading,
      fontSize: 15,
      color: colors.text,
    },
    emptyText: {
      ...typography.body,
      color: colors.textSecondary,
    },
    quickNotesWrap: {
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
    quickNoteChip: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    quickNoteText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.primaryText,
    },
    messageBubble: {
      maxWidth: '84%',
      padding: spacing.md,
      borderRadius: radii.lg,
      gap: 4,
    },
    localBubble: {
      alignSelf: 'flex-end',
      backgroundColor: colors.primary,
      borderBottomRightRadius: 4,
    },
    remoteBubble: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderBottomLeftRadius: 4,
    },
    metaHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    senderName: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
      flexShrink: 1,
    },
    localSenderName: {
      color: colors.onPrimary,
      opacity: 0.9,
    },
    timestamp: {
      fontSize: 10,
      fontWeight: '500',
      color: colors.textMuted,
    },
    localTimestamp: {
      color: colors.chatSelfSubtext,
    },
    messageText: {
      ...typography.body,
      lineHeight: 20,
      color: colors.text,
    },
    localMessageText: {
      color: colors.onPrimary,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      gap: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    input: {
      flex: 1,
      minHeight: 48,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.lg,
      paddingHorizontal: spacing.md,
      fontSize: 15,
      color: colors.text,
    },
    sendBtn: {
      minWidth: 74,
    },
  });