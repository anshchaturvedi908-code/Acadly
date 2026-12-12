import React, { useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { redactErrorForUser } from '@shared/security';
import { Button, colors, radii, Screen, spacing, StatusBanner } from '@shared/ui';

import { CrisisHelplineBanner } from '../components/CrisisHelplineBanner';
import {
  useCounselorBookings,
  useCreateCounselorBooking,
  useVerifiedCounselors,
} from '../hooks/useWellbeing';
import type { Counselor } from '../types';

const CounselorCard = React.memo(function CounselorCard({
  counselor,
  disabled,
  onBook,
}: {
  counselor: Counselor;
  disabled: boolean;
  onBook: (counselor: Counselor) => void;
}) {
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
      <Text style={styles.metaLine}>
        Languages: {counselor.languages.join(', ')}
      </Text>
      <Text style={styles.metaLine}>
        Next Available: {counselor.next_available_slot}
      </Text>
      <Button
        label={disabled ? 'Offline — Reconnect to Book' : 'Book Session'}
        disabled={disabled}
        onPress={() => onBook(counselor)}
        style={styles.bookButton}
      />
    </View>
  );
});

const LANGUAGES = ['All', 'English', 'Hindi', 'Marathi', 'Tamil', 'Bengali'] as const;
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

export function CounselorDirectoryScreen() {
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const [language, setLanguage] = useState<string>('All');
  const [maxFee, setMaxFee] = useState<number | null>(null);
  const [availability, setAvailability] = useState<
    'all' | 'today' | 'this_week' | 'weekends'
  >('all');

  const { data: counselors = [], isLoading } = useVerifiedCounselors({
    language,
    maxFee,
    availability,
  });
  const { data: bookings = [] } = useCounselorBookings(userId);
  const createBooking = useCreateCounselorBooking(userId);

  const [selectedCounselor, setSelectedCounselor] = useState<Counselor | null>(
    null,
  );
  const [selectedLanguage, setSelectedLanguage] = useState('English');
  const [sessionMode, setSessionMode] = useState<'video' | 'audio'>('video');
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);

  const openBooking = useCallback((counselor: Counselor) => {
    setSelectedCounselor(counselor);
    setSelectedLanguage(counselor.languages[0] ?? 'English');
    setSessionMode('video');
  }, []);

  const handleConfirmBooking = async () => {
    if (!selectedCounselor) {
      return;
    }
    setBanner(null);
    try {
      await createBooking.mutateAsync({
        counselorId: selectedCounselor.id,
        preferredSlot: selectedCounselor.next_available_slot,
        preferredLanguage: selectedLanguage,
        sessionMode,
      });
      setSelectedCounselor(null);
      setBanner({
        tone: 'success',
        message: `Session request sent to ${selectedCounselor.full_name} for ${selectedCounselor.next_available_slot}.`,
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(err),
      });
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>Connect with a Counselor</Text>
      <Text style={styles.subtitle}>
        Verified counselors supporting students. Filter by language, fee, and
        availability.
      </Text>

      <CrisisHelplineBanner prominent={false} />

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <View style={styles.filterCard}>
        <Text style={styles.filterLabel}>Language</Text>
        <View style={styles.chipRow}>
          {LANGUAGES.map((lang) => {
            const active = language === lang;
            return (
              <Pressable
                key={lang}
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
        <View style={styles.chipRow}>
          {FEE_FILTERS.map((item) => {
            const active = maxFee === item.maxFee;
            return (
              <Pressable
                key={item.label}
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
        <View style={styles.chipRow}>
          {AVAILABILITY_FILTERS.map((item) => {
            const active = availability === item.value;
            return (
              <Pressable
                key={item.value}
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
            onBook={openBooking}
          />
        ))
      )}

      {bookings.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.filterLabel}>Your Requested Sessions</Text>
          {bookings.map((b) => (
            <View key={b.id} style={styles.bookingRow}>
              <Text style={styles.metaLine}>
                {b.preferred_slot} • {b.session_mode.toUpperCase()} •{' '}
                {b.preferred_language} ({b.status})
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <Modal
        visible={Boolean(selectedCounselor)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedCounselor(null)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <Text style={styles.title}>Book Counseling Session</Text>
          <Text style={styles.subtitle}>
            {selectedCounselor?.full_name} •{' '}
            {selectedCounselor?.next_available_slot}
          </Text>

          <Text style={styles.filterLabel}>Preferred Language</Text>
          <View style={styles.chipRow}>
            {(selectedCounselor?.languages ?? ['English']).map((lang) => {
              const active = selectedLanguage === lang;
              return (
                <Pressable
                  key={lang}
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
          <View style={styles.chipRow}>
            {(['video', 'audio'] as const).map((mode) => {
              const active = sessionMode === mode;
              return (
                <Pressable
                  key={mode}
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
            label="Confirm Booking Request"
            loading={createBooking.isPending}
            onPress={() => void handleConfirmBooking()}
            style={styles.bookButton}
          />
          <Button
            label="Cancel"
            variant="ghost"
            onPress={() => setSelectedCounselor(null)}
          />
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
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
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.primary,
  },
  muted: {
    fontSize: 14,
    color: colors.textSecondary,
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
    color: colors.primary,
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
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.xl,
  },
});
