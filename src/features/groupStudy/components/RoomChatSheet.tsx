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
 * Tactile bottom-sheet room chat modal with drag handle, sender headers,
 * tabular timestamps, and keyboard avoidance.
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
            <View style={styles.handleRow}>
              <View style={styles.dragHandle} />
            </View>

            <View style={styles.header}>
              <View style={styles.headerMeta}>
                <Text style={styles.title} accessibilityRole="header">
                  Room Chat
                </Text>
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
                  <Text style={styles.emptyTitle}>Quiet table</Text>
                  <Text style={styles.emptyText}>
                    Share focus goals, links, or quick study prompts here.
                    Messages disappear when you leave.
                  </Text>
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
                placeholder={
                  isOffline
                    ? 'Offline · Reconnect to message'
                    : 'Message study room...'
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
      maxHeight: '86%',
      minHeight: '55%',
      justifyContent: 'flex-end',
    },
    sheet: {
      flex: 1,
      backgroundColor: colors.background,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      borderTopWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    handleRow: {
      alignItems: 'center',
      paddingTop: spacing.sm,
      paddingBottom: spacing.xs,
    },
    dragHandle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
      gap: spacing.sm,
    },
    headerMeta: {
      flex: 1,
      gap: 2,
    },
    title: {
      ...typography.heading,
      color: colors.text,
    },
    subtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    closePill: {
      minHeight: 36,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.text,
    },
    errorWrap: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.sm,
    },
    listContent: {
      flexGrow: 1,
      padding: spacing.xl,
      gap: spacing.md,
    },
    emptyCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.lg,
      padding: spacing.lg,
      gap: spacing.xs,
    },
    emptyTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    emptyText: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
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
      fontSize: 14,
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
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      fontSize: 15,
      color: colors.text,
    },
    sendBtn: {
      minWidth: 74,
    },
  });
