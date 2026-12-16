import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  type AlertButton,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { isHttpsUrl, redactErrorForUser } from '@shared/security';
import {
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

export interface PickedAvatarAsset {
  fileUri: string;
  mimeType?: string;
}

interface ProfilePhotoPickerProps {
  avatarUrl?: string | null;
  displayName?: string | null;
  isUploading?: boolean;
  disabled?: boolean;
  onSelectPhoto: (asset: PickedAvatarAsset) => Promise<void>;
  onRemovePhoto: () => Promise<void>;
  onBeforeAction?: () => void;
  onSuccessMessage?: (message: string) => void;
}

/**
 * Circular studio avatar preview & native camera/photo library upload picker.
 */
export function ProfilePhotoPicker({
  avatarUrl,
  displayName,
  isUploading = false,
  disabled = false,
  onSelectPhoto,
  onRemovePhoto,
  onBeforeAction,
  onSuccessMessage,
}: ProfilePhotoPickerProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);

  const [imageFailed, setImageFailed] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUrl]);

  const busy = isUploading || localBusy;
  const isDisabled = disabled || busy;
  const hasStoredPhoto = Boolean(avatarUrl && avatarUrl.trim().length > 0);
  const safeAvatarUrl =
    !imageFailed && isHttpsUrl(avatarUrl) ? avatarUrl.trim() : null;

  const trimmedName = displayName?.trim() ?? '';
  const monogramInitial = (
    trimmedName.length > 0 ? trimmedName.slice(0, 1) : 'S'
  ).toUpperCase();

  const processSelectedAsset = async (
    result: ImagePicker.ImagePickerResult,
  ) => {
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return;
    }

    const asset = result.assets[0];
    if (!asset?.uri) {
      setPickerError(
        'Selected photo could not be read. Please choose another image.',
      );
      return;
    }

    await onSelectPhoto({
      fileUri: asset.uri,
      mimeType: asset.mimeType ?? undefined,
    });
    onSuccessMessage?.('Profile photo updated.');
  };

  const handlePickFromLibrary = async () => {
    setPickerError(null);
    onBeforeAction?.();
    setLocalBusy(true);

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPickerError(
          permission.canAskAgain
            ? 'Photo library permission is needed to choose a profile picture.'
            : 'Photo library access was denied. Enable Photos access in your device settings to upload a profile picture.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      await processSelectedAsset(result);
    } catch (error) {
      setPickerError(redactErrorForUser(error));
    } finally {
      setLocalBusy(false);
    }
  };

  const handleTakePhoto = async () => {
    setPickerError(null);
    onBeforeAction?.();
    setLocalBusy(true);

    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setPickerError(
          permission.canAskAgain
            ? 'Camera permission is needed to take a profile picture.'
            : 'Camera access was denied. Enable Camera access in your device settings to take a profile picture.',
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      await processSelectedAsset(result);
    } catch (error) {
      setPickerError(redactErrorForUser(error));
    } finally {
      setLocalBusy(false);
    }
  };

  const handleRemove = async () => {
    setPickerError(null);
    onBeforeAction?.();
    setLocalBusy(true);

    try {
      await onRemovePhoto();
      onSuccessMessage?.('Profile photo removed.');
    } catch (error) {
      setPickerError(redactErrorForUser(error));
    } finally {
      setLocalBusy(false);
    }
  };

  const openActionSheet = () => {
    if (isDisabled) {
      return;
    }

    setPickerError(null);
    onBeforeAction?.();

    const buttons: AlertButton[] = [
      {
        text: 'Choose from Library',
        onPress: () => {
          void handlePickFromLibrary();
        },
      },
      {
        text: 'Take Photo',
        onPress: () => {
          void handleTakePhoto();
        },
      },
    ];

    if (hasStoredPhoto) {
      buttons.push({
        text: 'Remove Photo',
        style: 'destructive',
        onPress: () => {
          void handleRemove();
        },
      });
    }

    // Android AlertDialog shows at most 3 buttons; keeping cancelable: true when
    // Remove Photo is included ensures all 3 options stay clickable on Android.
    if (!hasStoredPhoto || Platform.OS !== 'android') {
      buttons.push({
        text: 'Cancel',
        style: 'cancel',
      });
    }

    Alert.alert(
      hasStoredPhoto ? 'Update Profile Photo' : 'Add Profile Photo',
      'Choose a clear square photo for your study room profile (max 5 MB).',
      buttons,
      { cancelable: true },
    );
  };

  const actionLabel = busy
    ? 'Updating...'
    : hasStoredPhoto
      ? 'Change Photo'
      : 'Upload Photo';

  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={
            hasStoredPhoto ? 'Change profile photo' : 'Upload profile photo'
          }
          accessibilityHint="Opens options to choose a photo or take one with your camera"
          accessibilityState={{ disabled: isDisabled, busy }}
          disabled={isDisabled}
          onPress={openActionSheet}
          scaleTo={0.96}
          style={[styles.avatarTouch, disabled && !busy && styles.disabled]}
        >
          <View style={styles.avatarHalo}>
            <View style={styles.avatarFrame}>
              {busy ? (
                <SkeletonBox width={80} height={80} borderRadius={40} />
              ) : safeAvatarUrl ? (
                <Image
                  source={{ uri: safeAvatarUrl }}
                  style={styles.avatarImage}
                  resizeMode="cover"
                  onError={() => setImageFailed(true)}
                  accessibilityLabel="Profile photo preview"
                />
              ) : (
                <Text style={styles.monogramText}>{monogramInitial}</Text>
              )}
            </View>
          </View>

          <View
            style={styles.cameraBadge}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <View style={styles.cameraGlyph}>
                <View style={styles.cameraTop} />
                <View style={styles.cameraBody}>
                  <View style={styles.cameraLens} />
                </View>
              </View>
            )}
          </View>
        </PressableScale>

        <View style={styles.metaColumn}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Profile Photo</Text>
            <View
              style={[
                styles.stateBadge,
                hasStoredPhoto
                  ? styles.stateBadgeActive
                  : styles.stateBadgeMuted,
              ]}
            >
              <Text
                style={[
                  styles.stateBadgeText,
                  hasStoredPhoto
                    ? styles.stateBadgeTextActive
                    : styles.stateBadgeTextMuted,
                ]}
              >
                {hasStoredPhoto ? 'Active' : 'Optional'}
              </Text>
            </View>
          </View>

          <Text style={styles.helperText}>
            Shown on your live study desk tile. JPEG, PNG, or WebP up to 5 MB.
          </Text>

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            accessibilityState={{ disabled: isDisabled, busy }}
            disabled={isDisabled}
            onPress={openActionSheet}
            scaleTo={0.96}
            style={[styles.actionButton, isDisabled && styles.disabled]}
          >
            <Text style={styles.actionButtonText}>{actionLabel}</Text>
          </PressableScale>
        </View>
      </View>

      {pickerError ? (
        <View style={styles.bannerWrap}>
          <StatusBanner message={pickerError} tone="error" />
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      width: '100%',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
    },
    avatarTouch: {
      width: 88,
      height: 88,
      borderRadius: 44,
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarHalo: {
      width: 88,
      height: 88,
      borderRadius: 44,
      padding: 3,
      borderWidth: 1.5,
      borderColor: colors.primaryBorder,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarFrame: {
      width: 80,
      height: 80,
      borderRadius: 40,
      overflow: 'hidden',
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarImage: {
      width: 80,
      height: 80,
      borderRadius: 40,
    },
    monogramText: {
      fontSize: 28,
      fontWeight: '700',
      color: colors.primaryText,
    },
    cameraBadge: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.primary,
      borderWidth: 2,
      borderColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cameraGlyph: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    cameraTop: {
      width: 6,
      height: 2,
      borderTopLeftRadius: 1.5,
      borderTopRightRadius: 1.5,
      backgroundColor: colors.onPrimary,
      marginBottom: 1,
    },
    cameraBody: {
      width: 13,
      height: 9,
      borderRadius: 2.5,
      borderWidth: 1.5,
      borderColor: colors.onPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cameraLens: {
      width: 3.5,
      height: 3.5,
      borderRadius: 1.75,
      backgroundColor: colors.onPrimary,
    },
    metaColumn: {
      flex: 1,
      minWidth: 0,
      gap: spacing.xs,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    title: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    stateBadge: {
      borderRadius: radii.pill,
      borderWidth: 1,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    stateBadgeActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    stateBadgeMuted: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    stateBadgeText: {
      fontSize: 10.5,
      fontWeight: '700',
    },
    stateBadgeTextActive: {
      color: colors.primaryText,
    },
    stateBadgeTextMuted: {
      color: colors.textMuted,
    },
    helperText: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
      marginBottom: spacing.xs,
    },
    actionButton: {
      minHeight: 40,
      alignSelf: 'flex-start',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xs,
      borderRadius: radii.pill,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    actionButtonText: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primaryText,
    },
    disabled: {
      opacity: 0.52,
    },
    bannerWrap: {
      marginTop: spacing.md,
    },
  });