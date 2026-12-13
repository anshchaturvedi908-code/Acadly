import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { redactErrorForUser } from '@shared/security';
import {
  Button,
  radii,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  useThemeStyles,
} from '@shared/ui';

import { CrisisHelplineBanner } from '../components/CrisisHelplineBanner';
import {
  useCancelCounselorBooking,
  useCounselorBookings,
  useCreateCounselorBooking,
  useVerifiedCounselors,
} from '../hooks/useWellbeing';
import type { Counselor } from '../types';
import type { WellbeingStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<WellbeingStackParamList, 'CounselorDirectory'>;

const CounselorCard = React.memo(function CounselorCard({
  counselor,
  disabled,
  alreadyRequested,
  onBook,
}: {
  counselor: Counselor;
  disabled: boolean;
  alreadyRequested: boolean;
  onBook: (counselor: Counselor) => void;
}) {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.counselorName}>{counselor.full_name}</Text>
        <Text style={styles.feeBadge}>
          {counselor.fee_inr === 0 ? 'Free' : `₹${counselor.fee_inr}`}
        </Text>
      </View>
      <Text style={styles.credentials}>{counselor.credentials}</Text>
      <Text style={styles.bio}>{counselor.bio}</Text>
      {counselor.specialties.length > 0 ? (
        <Text style={styles.metaLine}>
          Specialties: {counselor.specialties.join(' • ')}
        </Text>
      ) : null}
      <Text style={styles.metaLine}>
        Languages:{' '}
        {counselor.languages.length > 0
          ? counselor.languages.join(', ')
          : 'English'}
      </Text>
      <Text style={styles.metaLine}>
        Next Available: {counselor.next_available_slot}
      </Text>
      <Button
        label={
          alreadyRequested
            ? 'Request Already Sent'
            : disabled
              ? 'Offline — Reconnect to Book'
              : 'Book Session'
        }
        variant={alreadyRequested ? 'secondary' : 'primary'}
        disabled={disabled || alreadyRequested}
        onPress={() => onBook(counselor)}
        style={styles.bookButton}
      />
    </View>
  );
});

const LANGUAGES = [
  'All',
  'English',
  'Hindi',
  'Malayalam',
  'Marathi',
  'Tamil',
  'Bengali',
] as const;

const FEE_FILTERS = [
  { label: 'All Fees', maxFee: null },
  { label: 'Free (₹0)', maxFee: 0 },
  { label: 'Up to ₹800', maxFee: 800 },
] as const;

const AVAILABILITY_FILTERS = [
  { label: 'Any Time', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'This Week', value: 'this_week' },
  { label: 'Weekends', value: 'weekends' },
] as const;

export function CounselorDirectoryScreen({ navigation }: Props) {
  const styles = useThemeStyles(createStyles);
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const [language, setLanguage] = useState<string>('All');
  const [maxFee, setMaxFee] = useState<number | null>(null);
  const [availability, setAvailability] = useState<
    'all' | 'today' | 'this_week' | 'weekends'
  >('all');

  const {
    data: counselors = [],
    isLoading,
    isError: isCounselorsError,
    refetch: refetchCounselors,
  } = useVerifiedCounselors({
    language,
    maxFee,
    availability,
  });
  const {
    data: bookings = [],
    isError: isBookingsError,
    refetch: refetchBookings,
  } = useCounselorBookings(userId);
  const createBooking = useCreateCounselorBooking(userId);
  const cancelBooking = useCancelCounselorBooking(userId);

  const [selectedCounselor, setSelectedCounselor] = useState<Counselor | null>(
    null,
  );
  const [selectedLanguage, setSelectedLanguage] = useState('English');
  const [sessionMode, setSessionMode] = useState<'video' | 'audio'>('video');
  const [modalError, setModalError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);

  const counselorNameById = useMemo(
    () => new Map(counselors.map((c) => [c.id, c.full_name])),
    [counselors],
  );

  const activeBookingKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const b of bookings) {
      if (b.status === 'requested' || b.status === 'confirmed') {
        keys.add(`${b.counselor_id}:${b.preferred_slot}`);
      }
    }
    return keys;
  }, [bookings]);

  const modalLanguages = useMemo(() => {
    const langs = selectedCounselor?.languages;
    return langs && langs.length > 0 ? langs : ['English'];
  }, [selectedCounselor]);

  const openBooking = useCallback((counselor: Counselor) => {
    const availableLangs =
      counselor.languages.length > 0 ? counselor.languages : ['English'];
    setSelectedCounselor(counselor);
    setSelectedLanguage(availableLangs[0] ?? 'English');
    setSessionMode('video');
    setModalError(null);
  }, []);

  const closeBookingModal = () => {
    if (createBooking.isPending) {
      return;
    }
    setSelectedCounselor(null);
    setModalError(null);
  };

  const handleConfirmBooking = async () => {
    if (!selectedCounselor || !userId || createBooking.isPending || isOffline) {
      return;
    }
    setBanner(null);
    setModalError(null);
    try {
      await createBooking.mutateAsync({
        counselorId: selectedCounselor.id,
        preferredSlot: selectedCounselor.next_available_slot,
        preferredLanguage: selectedLanguage,
        sessionMode,
      });
      const bookedName = selectedCounselor.full_name;
      const bookedSlot = selectedCounselor.next_available_slot;
      setSelectedCounselor(null);
      setBanner({
        tone: 'success',
        message: `Session request sent to ${bookedName} for ${bookedSlot}.`,
      });
    } catch (err) {
      setModalError(redactErrorForUser(err));
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!userId || cancelBooking.isPending || isOffline) {
      return;
    }
    setBanner(null);
    try {
      await cancelBooking.mutateAsync(bookingId);
      setBanner({
        tone: 'success',
        message: 'Session request cancelled.',
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(err),
      });
    }
  };

  const goBackSafe = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('WellbeingHome');
    }
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Text style={styles.title} accessibilityRole="header">
          Connect with a Counselor
        </Text>
        <Button label="Back" variant="ghost" onPress={goBackSafe} />
      </View>
      <Text style={styles.subtitle}>
        Verified counselors supporting students. Filter by language, fee, and
        availability. Bookings are non-emergency scheduling requests; use the
        helpline below for immediate support.
      </Text>

      <CrisisHelplineBanner prominent={false} />

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <View style={styles.filterCard}>
        <Text style={styles.filterLabel}>Language</Text>
        <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Filter by language">
          {LANGUAGES.map((lang) => {
            const active = language === lang;
            return (
              <Pressable
                key={lang}
                accessibilityRole="radio"
                accessibilityLabel={lang}
                accessibilityState={{ selected: active }}
                hitSlop={4}
                onPress={() => setLanguage(lang)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {lang}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.filterLabel}>Fee</Text>
        <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Filter by fee">
          {FEE_FILTERS.map((item) => {
            const active = maxFee === item.maxFee;
            return (
              <Pressable
                key={item.label}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                hitSlop={4}
                onPress={() => setMaxFee(item.maxFee)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.filterLabel}>Availability</Text>
        <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Filter by availability">
          {AVAILABILITY_FILTERS.map((item) => {
            const active = availability === item.value;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                hitSlop={4}
                onPress={() => setAvailability(item.value)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isLoading ? (
        <Text style={styles.muted}>Loading verified counselors…</Text>
      ) : isCounselorsError ? (
        <View style={styles.errorState}>
          <StatusBanner
            message="Unable to load counselors. Check your connection and retry."
            tone="error"
          />
          <Button
            label="Retry Counselors"
            variant="secondary"
            onPress={() => void refetchCounselors()}
          />
        </View>
      ) : counselors.length === 0 ? (
        <Text style={styles.muted}>
          No counselors match the selected filters. Try broadening availability or
          fee.
        </Text>
      ) : (
        counselors.map((counselor) => (
          <CounselorCard
            key={counselor.id}
            counselor={counselor}
            disabled={isOffline}
            alreadyRequested={activeBookingKeys.has(
              `${counselor.id}:${counselor.next_available_slot}`,
            )}
            onBook={openBooking}
          />
        ))
      )}

      {isBookingsError ? (
        <View style={styles.errorState}>
          <StatusBanner
            message="Unable to load your requested sessions."
            tone="error"
          />
          <Button
            label="Retry Bookings"
            variant="secondary"
            onPress={() => void refetchBookings()}
          />
        </View>
      ) : bookings.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.filterLabel}>Your Requested Sessions</Text>
          {bookings.map((b) => (
            <View key={b.id} style={styles.bookingRow}>
              <View style={styles.bookingInfo}>
                <Text style={styles.bookingName}>
                  {counselorNameById.get(b.counselor_id) ?? 'Counselor'}
                </Text>
                <Text style={styles.metaLine}>
                  {b.preferred_slot} • {b.session_mode.toUpperCase()} •{' '}
                  {b.preferred_language} ({b.status})
                </Text>
              </View>
              {b.status === 'requested' ? (
                <Button
                  label="Cancel"
                  variant="ghost"
                  disabled={cancelBooking.isPending || isOffline}
                  onPress={() => void handleCancelBooking(b.id)}
                  style={styles.cancelRowBtn}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <Modal
        visible={Boolean(selectedCounselor)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeBookingModal}
      >
        <SafeAreaView style={styles.modalContainer}>
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.title} accessibilityRole="header">
              Book Counseling Session
            </Text>
            <Text style={styles.subtitle}>
              {selectedCounselor?.full_name} •{' '}
              {selectedCounselor?.next_available_slot}
            </Text>

            {modalError ? (
              <StatusBanner message={modalError} tone="error" />
            ) : null}

            <Text style={styles.filterLabel}>Preferred Language</Text>
            <View style={styles.chipRow} accessibilityRole="radiogroup">
              {modalLanguages.map((lang) => {
                const active = selectedLanguage === lang;
                return (
                  <Pressable
                    key={lang}
                    accessibilityRole="radio"
                    accessibilityLabel={lang}
                    accessibilityState={{ selected: active }}
                    hitSlop={4}
                    onPress={() => setSelectedLanguage(lang)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {lang}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.filterLabel}>Session Format</Text>
            <View style={styles.chipRow} accessibilityRole="radiogroup">
              {(['video', 'audio'] as const).map((mode) => {
                const active = sessionMode === mode;
                return (
                  <Pressable
                    key={mode}
                    accessibilityRole="radio"
                    accessibilityLabel={
                      mode === 'video' ? 'Video Call' : 'Audio Only'
                    }
                    accessibilityState={{ selected: active }}
                    hitSlop={4}
                    onPress={() => setSessionMode(mode)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {mode === 'video' ? 'Video Call' : 'Audio Only'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Button
              label={
                isOffline
                  ? 'Offline — Reconnect to Book'
                  : 'Confirm Booking Request'
              }
              loading={createBooking.isPending}
              disabled={isOffline}
              onPress={() => void handleConfirmBooking()}
              style={styles.bookButton}
            />
            <Button
              label="Cancel"
              variant="ghost"
              disabled={createBooking.isPending}
              onPress={closeBookingModal}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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
      lineHeight: 20,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    filterCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
    },
    filterLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
      marginTop: spacing.xs,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    chip: {
      minHeight: 40,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    chipActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.primaryText,
    },
    muted: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    errorState: {
      marginBottom: spacing.lg,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.md,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
    },
    counselorName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      flex: 1,
    },
    feeBadge: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.full,
    },
    credentials: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      marginTop: 2,
      marginBottom: spacing.sm,
    },
    bio: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    metaLine: {
      fontSize: 12,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    bookButton: {
      marginTop: spacing.sm,
    },
    bookingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.xs,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.sm,
    },
    bookingInfo: {
      flex: 1,
    },
    bookingName: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    cancelRowBtn: {
      minHeight: 40,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
    },
    modalContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    modalScroll: {
      padding: spacing.xl,
    },
  });
