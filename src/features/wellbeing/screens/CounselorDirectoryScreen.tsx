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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { redactErrorForUser } from '@shared/security';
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
  useThemeStyles,
} from '@shared/ui';

import { CrisisHelplineBanner } from '../components/CrisisHelplineBanner';
import {
  useCancelCounselorBooking,
  useCounselorBookings,
  useCreateCounselorBooking,
  useVerifiedCounselors,
} from '../hooks/useWellbeing';
import type { Counselor, CounselorBooking } from '../types';
import type { WellbeingStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<
  WellbeingStackParamList,
  'CounselorDirectory'
>;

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
  { label: '<= ₹800', maxFee: 800 },
] as const;

const AVAILABILITY_FILTERS = [
  { label: 'Any Time', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'This Week', value: 'this_week' },
  { label: 'Weekends', value: 'weekends' },
] as const;

const AVAILABILITY_LABELS: Record<string, string> = {
  today: 'Today',
  this_week: 'This Week',
  weekends: 'Weekends',
};

function getCounselorInitials(fullName: string): string {
  const cleaned = fullName.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/);
  const first = parts[0]?.[0] ?? 'C';
  const second = parts[1]?.[0] ?? '';
  return `${first}${second}`.toUpperCase();
}

const CounselorCard = React.memo(function CounselorCard({
  counselor,
  disabled,
  cancelling,
  activeBooking,
  onBook,
  onCancelBooking,
}: {
  counselor: Counselor;
  disabled: boolean;
  cancelling: boolean;
  activeBooking?: CounselorBooking;
  onBook: (counselor: Counselor) => void;
  onCancelBooking: (bookingId: string) => void;
}) {
  const styles = useThemeStyles(createStyles);
  const isConfirmed = activeBooking?.status === 'confirmed';
  const isRequested = activeBooking?.status === 'requested';

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.identityRow}>
          <View style={styles.monogramBadge}>
            <Text style={styles.monogramText}>
              {getCounselorInitials(counselor.full_name)}
            </Text>
          </View>
          <View style={styles.nameColumn}>
            <Text style={styles.counselorName} numberOfLines={1}>
              {counselor.full_name}
            </Text>
            <Text style={styles.credentials} numberOfLines={1}>
              {counselor.credentials}
            </Text>
          </View>
        </View>

        <View style={styles.headerBadges}>
          {counselor.verified ? (
            <View style={styles.verifiedPill}>
              <Text style={styles.verifiedPillText}>Verified</Text>
            </View>
          ) : null}
          {counselor.is_demo ? (
            <View style={styles.demoBadge}>
              <Text style={styles.demoBadgeText}>Sample</Text>
            </View>
          ) : null}
        </View>
      </View>

      <Text style={styles.bio}>{counselor.bio}</Text>

      {counselor.specialties.length > 0 ? (
        <View style={styles.specialtyRow}>
          {counselor.specialties.map((item) => (
            <View key={item} style={styles.specialtyChip}>
              <Text style={styles.specialtyText}>{item}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Session Fee</Text>
          <Text
            style={[
              styles.metaValue,
              tabularNums,
              counselor.fee_inr === 0 && styles.metaValueFree,
            ]}
          >
            {counselor.fee_inr === 0 ? 'Free' : `₹${counselor.fee_inr}`}
          </Text>
        </View>
        <View style={styles.metaDivider} />
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Languages</Text>
          <Text style={styles.metaValue} numberOfLines={1} ellipsizeMode="tail">
            {counselor.languages.length > 0
              ? counselor.languages.join(', ')
              : 'English'}
          </Text>
        </View>
      </View>

      <View style={styles.availabilityBar}>
        <View style={styles.availabilityTag}>
          <Text style={styles.availabilityTagText}>
            {AVAILABILITY_LABELS[counselor.availability_window] ?? 'Open'}
          </Text>
        </View>
        <Text style={styles.slotText} numberOfLines={1} ellipsizeMode="tail">
          Next: {counselor.next_available_slot}
        </Text>
      </View>

      {activeBooking ? (
        <View style={styles.bookedSection}>
          <View
            style={[
              styles.bookedStatusPill,
              isConfirmed ? styles.bookedConfirmed : styles.bookedRequested,
            ]}
          >
            <Text
              style={[
                styles.bookedStatusText,
                isConfirmed
                  ? styles.bookedConfirmedText
                  : styles.bookedRequestedText,
              ]}
            >
              {isConfirmed ? 'Session Confirmed' : 'Booking Requested'} ·{' '}
              {activeBooking.session_mode.toUpperCase()} ·{' '}
              {activeBooking.preferred_language}
            </Text>
          </View>
          {isRequested ? (
            <Button
              label="Cancel Request"
              variant="secondary"
              loading={cancelling}
              disabled={disabled}
              onPress={() => onCancelBooking(activeBooking.id)}
            />
          ) : null}
        </View>
      ) : (
        <Button
          label={disabled ? 'Offline · Reconnect to Book' : 'Book Session'}
          disabled={disabled}
          onPress={() => onBook(counselor)}
        />
      )}
    </View>
  );
});

export function CounselorDirectoryScreen({ navigation }: Props) {
  const styles = useThemeStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const [language, setLanguage] = useState<string>('All');
  const [maxFee, setMaxFee] = useState<number | null>(null);
  const [availability, setAvailability] = useState<
    'all' | 'today' | 'this_week' | 'weekends'
  >('all');

  const { data: allVerifiedCounselors = [] } = useVerifiedCounselors({});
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

  const hasActiveFilters =
    language !== 'All' || maxFee !== null || availability !== 'all';

  const resetFilters = () => {
    setLanguage('All');
    setMaxFee(null);
    setAvailability('all');
  };

  const freeCounselorCount = useMemo(
    () => allVerifiedCounselors.filter((c) => c.fee_inr === 0).length,
    [allVerifiedCounselors],
  );

  const activeBookingCount = useMemo(
    () =>
      bookings.filter(
        (b) => b.status === 'requested' || b.status === 'confirmed',
      ).length,
    [bookings],
  );

  const counselorNameById = useMemo(() => {
    const source =
      allVerifiedCounselors.length > 0 ? allVerifiedCounselors : counselors;
    return new Map(source.map((c) => [c.id, c.full_name]));
  }, [allVerifiedCounselors, counselors]);

  const activeBookingByKey = useMemo(() => {
    const utcToday = new Date().toISOString().slice(0, 10);
    const map = new Map<string, CounselorBooking>();
    for (const b of bookings) {
      if (
        (b.status === 'requested' || b.status === 'confirmed') &&
        b.requested_date === utcToday
      ) {
        const key = `${b.counselor_id}:${b.preferred_slot}`;
        if (!map.has(key)) {
          map.set(key, b);
        }
      }
    }
    return map;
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

  const handleCancelBooking = useCallback(
    async (bookingId: string) => {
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
    },
    [cancelBooking, isOffline, userId],
  );

  const goBackSafe = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('WellbeingHome');
    }
  };

  return (
    <Screen>
      {/* Obsidian Counselor Care Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroTagPill}>
            <View style={styles.heroLiveDot} />
            <Text style={styles.heroTagText}>Verified Care</Text>
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={goBackSafe}
            scaleTo={0.95}
            style={styles.heroBackPill}
          >
            <Text style={styles.heroBackText}>Back</Text>
          </PressableScale>
        </View>

        <View style={styles.heroCopy}>
          <Text style={styles.heroTitle} accessibilityRole="header">
            Counselor Directory
          </Text>
          <Text style={styles.heroSubtitle}>
            Verified student counselors supporting exam stress, focus burnout,
            and emotional wellbeing.
          </Text>
        </View>

        <View style={styles.heroBentoRow}>
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Verified</Text>
            <Text style={[styles.heroBentoAccent, tabularNums]}>
              {allVerifiedCounselors.length || counselors.length}
            </Text>
          </View>
          <View style={styles.heroBentoDivider} />
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Free (₹0)</Text>
            <Text style={[styles.heroBentoValue, tabularNums]}>
              {freeCounselorCount}
            </Text>
          </View>
          <View style={styles.heroBentoDivider} />
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Requests</Text>
            <Text style={[styles.heroBentoValue, tabularNums]}>
              {activeBookingCount}
            </Text>
          </View>
        </View>
      </View>

      <CrisisHelplineBanner prominent={false} />

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      {/* Filter Controls */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionEyebrow}>FILTER COUNSELORS</Text>
        {hasActiveFilters ? (
          <PressableScale
            accessibilityLabel="Reset counselor filters"
            hitSlop={8}
            onPress={resetFilters}
            style={styles.resetPill}
          >
            <Text style={styles.resetPillText}>Reset</Text>
          </PressableScale>
        ) : (
          <Text style={[styles.sectionMeta, tabularNums]}>
            {counselors.length} shown
          </Text>
        )}
      </View>

      <View style={styles.filterCard}>
        <Text style={styles.filterLabel}>Language</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalChipTrack}
          accessibilityRole="radiogroup"
          accessibilityLabel="Filter by language"
        >
          {LANGUAGES.map((lang) => {
            const active = language === lang;
            return (
              <PressableScale
                key={lang}
                accessibilityRole="radio"
                accessibilityLabel={lang}
                accessibilityState={{ selected: active }}
                hitSlop={4}
                onPress={() => setLanguage(lang)}
                scaleTo={0.96}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {lang}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>

        <Text style={styles.filterLabel}>Max Fee</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalChipTrack}
          accessibilityRole="radiogroup"
          accessibilityLabel="Filter by fee"
        >
          {FEE_FILTERS.map((item) => {
            const active = maxFee === item.maxFee;
            return (
              <PressableScale
                key={item.label}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                hitSlop={4}
                onPress={() => setMaxFee(item.maxFee)}
                scaleTo={0.96}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    tabularNums,
                    active && styles.chipTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>

        <Text style={styles.filterLabel}>Availability</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalChipTrackLast}
          accessibilityRole="radiogroup"
          accessibilityLabel="Filter by availability"
        >
          {AVAILABILITY_FILTERS.map((item) => {
            const active = availability === item.value;
            return (
              <PressableScale
                key={item.value}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                hitSlop={4}
                onPress={() => setAvailability(item.value)}
                scaleTo={0.96}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {item.label}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.skeletonStack}>
          <View style={styles.card}>
            <SkeletonBox width="62%" height={20} borderRadius={radii.sm} />
            <SkeletonBox width="45%" height={14} borderRadius={radii.sm} />
            <SkeletonBox width="100%" height={46} borderRadius={radii.md} />
          </View>
          <View style={styles.card}>
            <SkeletonBox width="56%" height={20} borderRadius={radii.sm} />
            <SkeletonBox width="40%" height={14} borderRadius={radii.sm} />
            <SkeletonBox width="100%" height={46} borderRadius={radii.md} />
          </View>
        </View>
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
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No matching counselors</Text>
          <Text style={styles.emptySubtitle}>
            Try clearing one or more filters to view all verified availability.
          </Text>
          {hasActiveFilters ? (
            <Button
              label="Reset All Filters"
              variant="secondary"
              onPress={resetFilters}
            />
          ) : null}
        </View>
      ) : (
        counselors.map((counselor) => (
          <CounselorCard
            key={counselor.id}
            counselor={counselor}
            disabled={isOffline}
            cancelling={cancelBooking.isPending}
            activeBooking={activeBookingByKey.get(
              `${counselor.id}:${counselor.next_available_slot}`,
            )}
            onBook={openBooking}
            onCancelBooking={(bookingId) => void handleCancelBooking(bookingId)}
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
        <>
          <Text style={styles.sectionEyebrow}>SESSION REQUEST HISTORY</Text>
          <View style={styles.card}>
            {bookings.map((b, index) => (
              <View key={b.id}>
                {index > 0 ? <View style={styles.hairline} /> : null}
                <View style={styles.bookingRow}>
                  <View style={styles.bookingInfo}>
                    <Text style={styles.bookingName}>
                      {counselorNameById.get(b.counselor_id) ?? 'Counselor'}
                    </Text>
                    <Text style={styles.metaCaption}>
                      {b.preferred_slot} · {b.session_mode.toUpperCase()} ·{' '}
                      {b.preferred_language}
                    </Text>
                  </View>

                  <View style={styles.bookingRight}>
                    <View
                      style={[
                        styles.bookingBadge,
                        b.status === 'confirmed'
                          ? styles.bookedConfirmed
                          : b.status === 'cancelled'
                            ? styles.bookedCancelled
                            : styles.bookedRequested,
                      ]}
                    >
                      <Text
                        style={[
                          styles.bookingBadgeText,
                          b.status === 'confirmed'
                            ? styles.bookedConfirmedText
                            : b.status === 'cancelled'
                              ? styles.bookedCancelledText
                              : styles.bookedRequestedText,
                        ]}
                      >
                        {b.status}
                      </Text>
                    </View>

                    {b.status === 'requested' ? (
                      <PressableScale
                        accessibilityLabel="Cancel session request"
                        disabled={cancelBooking.isPending || isOffline}
                        hitSlop={6}
                        onPress={() => void handleCancelBooking(b.id)}
                        style={styles.cancelChip}
                      >
                        <Text style={styles.cancelChipText}>Cancel</Text>
                      </PressableScale>
                    ) : null}
                  </View>
                </View>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {/* Obsidian Bottom Sheet Booking Modal */}
      <Modal
        visible={Boolean(selectedCounselor)}
        transparent
        statusBarTranslucent
        animationType="slide"
        onRequestClose={closeBookingModal}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable
            accessibilityLabel="Close booking sheet"
            onPress={closeBookingModal}
            style={styles.sheetDismiss}
          />
          <View style={styles.sheetCard}>
            <View style={styles.sheetHeaderShell}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeaderRow}>
                <View style={styles.sheetHeaderCopy}>
                  <Text style={styles.sheetTitle} accessibilityRole="header">
                    Book Session
                  </Text>
                  <Text style={styles.sheetSubtitle} numberOfLines={1}>
                    {selectedCounselor?.full_name} ·{' '}
                    {selectedCounselor?.next_available_slot}
                  </Text>
                </View>
                <PressableScale
                  accessibilityLabel="Close booking sheet"
                  disabled={createBooking.isPending}
                  onPress={closeBookingModal}
                  style={styles.heroBackPill}
                >
                  <Text style={styles.heroBackText}>Close</Text>
                </PressableScale>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[
                styles.sheetBody,
                {
                  paddingBottom: Math.max(insets.bottom, spacing.lg),
                  paddingLeft: Math.max(insets.left, spacing.lg),
                  paddingRight: Math.max(insets.right, spacing.lg),
                },
              ]}
            >
              {modalError ? (
                <StatusBanner message={modalError} tone="error" />
              ) : null}

              <Text style={styles.filterLabel}>Preferred Language</Text>
              <View style={styles.wrapChips} accessibilityRole="radiogroup">
                {modalLanguages.map((lang) => {
                  const active = selectedLanguage === lang;
                  return (
                    <PressableScale
                      key={lang}
                      accessibilityRole="radio"
                      accessibilityLabel={lang}
                      accessibilityState={{ selected: active }}
                      onPress={() => setSelectedLanguage(lang)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {lang}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>

              <Text style={styles.filterLabel}>Session Format</Text>
              <View style={styles.wrapChips} accessibilityRole="radiogroup">
                {(['video', 'audio'] as const).map((mode) => {
                  const active = sessionMode === mode;
                  return (
                    <PressableScale
                      key={mode}
                      accessibilityRole="radio"
                      accessibilityLabel={
                        mode === 'video' ? 'Video Call' : 'Audio Only'
                      }
                      accessibilityState={{ selected: active }}
                      onPress={() => setSessionMode(mode)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {mode === 'video' ? 'Video Call' : 'Audio Only'}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>

              <View style={styles.modalActions}>
                <Button
                  label={
                    isOffline
                      ? 'Offline · Reconnect to Book'
                      : 'Confirm Booking Request'
                  }
                  loading={createBooking.isPending}
                  disabled={isOffline}
                  onPress={() => void handleConfirmBooking()}
                />
                <Button
                  label="Cancel"
                  variant="ghost"
                  disabled={createBooking.isPending}
                  onPress={closeBookingModal}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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
    heroBackPill: {
      minHeight: 34,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroBackText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    heroCopy: {
      gap: 4,
    },
    heroTitle: {
      ...typography.title,
      fontSize: 23,
      color: colors.timerCardText,
    },
    heroSubtitle: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.timerCardLabel,
    },
    heroBentoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: colors.timerCardBorder,
      paddingTop: spacing.md,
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
      fontSize: 16,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    heroBentoAccent: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    sectionEyebrow: {
      fontSize: 11,
      lineHeight: 15,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.textSecondary,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    sectionMeta: {
      ...typography.caption,
      color: colors.textMuted,
    },
    filterCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.lg,
      gap: spacing.xs,
    },
    resetPill: {
      minHeight: 30,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    resetPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    filterLabel: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textSecondary,
      marginTop: spacing.xs,
      marginBottom: 4,
    },
    horizontalChipTrack: {
      gap: spacing.xs,
      paddingBottom: spacing.xs,
    },
    horizontalChipTrackLast: {
      gap: spacing.xs,
    },
    wrapChips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.md,
    },
    chip: {
      minHeight: 38,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radii.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    chipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.onPrimary,
      fontWeight: '700',
    },
    skeletonStack: {
      gap: spacing.md,
    },
    errorState: {
      marginBottom: spacing.lg,
    },
    emptyCard: {
      ...hairline.card(colors),
      padding: spacing.xl,
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    emptyTitle: {
      ...typography.subheading,
      color: colors.text,
    },
    emptySubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      textAlign: 'center',
      fontWeight: '400',
    },
    card: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.md,
      gap: spacing.md,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    identityRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    monogramBadge: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monogramText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.primaryText,
    },
    nameColumn: {
      flex: 1,
      gap: 2,
    },
    counselorName: {
      ...typography.heading,
      fontSize: 16,
      color: colors.text,
    },
    credentials: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    headerBadges: {
      alignItems: 'flex-end',
      gap: 4,
    },
    verifiedPill: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    verifiedPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    demoBadge: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    demoBadgeText: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    bio: {
      ...typography.body,
      lineHeight: 20,
      color: colors.text,
    },
    specialtyRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    specialtyChip: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    specialtyText: {
      fontSize: 11.5,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    metaGrid: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      gap: spacing.md,
    },
    metaItem: {
      flex: 1,
      gap: 2,
    },
    metaDivider: {
      width: 1,
      height: 28,
      backgroundColor: colors.border,
    },
    metaLabel: {
      fontSize: 11,
      color: colors.textMuted,
    },
    metaValue: {
      ...typography.label,
      fontSize: 13.5,
      color: colors.text,
    },
    metaValueFree: {
      color: colors.successText,
    },
    availabilityBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    availabilityTag: {
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    availabilityTagText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accentText,
    },
    slotText: {
      flex: 1,
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    bookedSection: {
      gap: spacing.sm,
    },
    bookedStatusPill: {
      borderRadius: radii.md,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    bookedRequested: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    bookedConfirmed: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    bookedCancelled: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    bookedStatusText: {
      ...typography.caption,
      fontWeight: '600',
    },
    bookedRequestedText: {
      color: colors.primaryText,
    },
    bookedConfirmedText: {
      color: colors.successText,
    },
    bookedCancelledText: {
      color: colors.textMuted,
    },
    hairline: {
      ...hairline.divider(colors),
    },
    bookingRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm,
      gap: spacing.sm,
    },
    bookingInfo: {
      flex: 1,
      gap: 2,
    },
    bookingName: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    metaCaption: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    bookingRight: {
      alignItems: 'flex-end',
      gap: 4,
    },
    bookingBadge: {
      borderWidth: 1,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    bookingBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'capitalize',
    },
    cancelChip: {
      minHeight: 34,
      paddingHorizontal: spacing.sm,
      justifyContent: 'center',
    },
    cancelChipText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.dangerText,
    },
    sheetBackdrop: {
      flex: 1,
      backgroundColor: colors.modalScrim,
      justifyContent: 'flex-end',
    },
    sheetDismiss: {
      flex: 1,
    },
    sheetCard: {
      backgroundColor: colors.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderTopWidth: 1,
      borderColor: colors.timerCardBorder,
      maxHeight: '85%',
      overflow: 'hidden',
    },
    sheetHeaderShell: {
      backgroundColor: colors.timerCard,
      borderBottomWidth: 1,
      borderBottomColor: colors.timerCardBorder,
      paddingTop: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.timerCardBorder,
    },
    sheetHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    sheetHeaderCopy: {
      flex: 1,
      gap: 2,
    },
    sheetTitle: {
      ...typography.heading,
      fontSize: 18,
      color: colors.timerCardText,
    },
    sheetSubtitle: {
      ...typography.caption,
      color: colors.timerCardLabel,
      fontWeight: '400',
    },
    sheetBody: {
      paddingTop: spacing.lg,
    },
    modalActions: {
      gap: spacing.sm,
      marginTop: spacing.md,
    },
  });