import React, { useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { redactErrorForUser } from '@shared/security';
import {
  Button,
  radii,
  spacing,
  StatusBanner,
  type ThemeColors,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import type { RoomChatMessage } from '../types';

interface RoomChatSheetProps {
  visible: boolean;
  messages: RoomChatMessage[];
  onClose: () => void;
  onSend: (text: string) => Promise<void>;
}

export function RoomChatSheet({
  visible,
  messages,
  onClose,
  onSend,
}: RoomChatSheetProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const listRef = useRef<FlatList<RoomChatMessage>>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) {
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
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Study Room Chat
          </Text>
          <Button label="Close" variant="ghost" onPress={onClose} />
        </View>

        {sendError ? (
          <View style={styles.errorWrap}>
            <StatusBanner message={sendError} tone="error" />
          </View>
        ) : null}

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd({ animated: true })
            }
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                No messages yet. Share notes or questions with your study group.
              </Text>
            }
            renderItem={({ item }) => (
              <View
                style={[
                  styles.messageBubble,
                  item.isLocal ? styles.localBubble : styles.remoteBubble,
                ]}
              >
                <Text
                  style={[
                    styles.senderName,
                    item.isLocal && styles.localSenderName,
                  ]}
                >
                  {item.isLocal ? 'You' : item.senderDisplayName}
                </Text>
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
              placeholder="Message study group…"
              placeholderTextColor={colors.textMuted}
              keyboardAppearance={isDark ? 'dark' : 'light'}
              maxLength={1000}
              onSubmitEditing={() => void handleSend()}
              returnKeyType="send"
            />
            <Button
              label="Send"
              loading={sending}
              disabled={!draft.trim()}
              onPress={() => void handleSend()}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    flex: {
      flex: 1,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    errorWrap: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    listContent: {
      flexGrow: 1,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    emptyText: {
      textAlign: 'center',
      marginTop: spacing.xl,
      color: colors.textSecondary,
      fontSize: 14,
    },
    messageBubble: {
      maxWidth: '82%',
      padding: spacing.md,
      borderRadius: radii.md,
    },
    localBubble: {
      alignSelf: 'flex-end',
      backgroundColor: colors.primary,
    },
    remoteBubble: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    senderName: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
      marginBottom: 2,
    },
    localSenderName: {
      color: colors.chatSelfSubtext,
    },
    messageText: {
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
      padding: spacing.md,
      gap: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    input: {
      flex: 1,
      minHeight: 44,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      fontSize: 15,
      color: colors.text,
    },
  });
