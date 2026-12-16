import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';
import { isUuid } from '@shared/security';

import {
  cancelCounselorBooking,
  createCounselorBooking,
  fetchCounselorBookings,
  fetchVerifiedCounselors,
  fetchWellbeingLogs,
  fetchWellbeingReportById,
  fetchWellbeingReports,
  generateWellbeingReport,
  saveDailyWellbeingLog,
} from '../api/wellbeingApi';
import type {
  CounselorBooking,
  CounselorFilterOptions,
  CreateCounselorBookingInput,
  DecryptedWellbeingLog,
  UpsertWellbeingLogInput,
  WellbeingReport,
} from '../types';

export function useWellbeingLogs(userId: string | null, days = 14) {
  return useQuery({
    queryKey: queryKeys.wellbeing.logs(userId ?? '', days),
    queryFn: () => fetchWellbeingLogs(days),
    enabled: Boolean(userId),
  });
}

export function useSaveWellbeingLog(userId: string | null, days = 14) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsertWellbeingLogInput) => saveDailyWellbeingLog(input),
    onSuccess: ({ log }) => {
      if (!userId) {
        return;
      }
      const key = queryKeys.wellbeing.logs(userId, days);
      client.setQueryData<{ logs: DecryptedWellbeingLog[]; daysLogged: number }>(
        key,
        (prev) => {
          const filtered = (prev?.logs ?? []).filter(
            (entry) => entry.logDate !== log.logDate,
          );
          const nextLogs = [log, ...filtered].sort((a, b) =>
            b.logDate.localeCompare(a.logDate),
          );
          return {
            logs: nextLogs,
            daysLogged:
              days === 14
                ? nextLogs.length
                : (prev?.daysLogged ?? nextLogs.length),
          };
        },
      );
      void client.invalidateQueries({
        queryKey: ['wellbeing', 'logs', userId],
      });
    },
  });
}

export function useWellbeingReports(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.wellbeing.reports(userId ?? ''),
    queryFn: () => fetchWellbeingReports(userId!),
    enabled: Boolean(userId),
  });
}

export function useWellbeingReportById(reportId: string, userId: string | null) {
  return useQuery({
    queryKey: ['wellbeing', 'report', userId ?? '', reportId] as const,
    queryFn: () => fetchWellbeingReportById(reportId, userId!),
    enabled: Boolean(userId) && isUuid(reportId),
  });
}

export function useGenerateWellbeingReport(userId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (windowDays: number = 14) => generateWellbeingReport(windowDays),
    onSuccess: ({ report }) => {
      if (!userId) {
        return;
      }
      client.setQueryData<WellbeingReport[]>(
        queryKeys.wellbeing.reports(userId),
        (prev) => [
          report,
          ...(prev ?? []).filter((item) => item.id !== report.id),
        ],
      );
      client.setQueryData(
        ['wellbeing', 'report', userId, report.id],
        report,
      );
      void client.invalidateQueries({
        queryKey: queryKeys.wellbeing.reports(userId),
      });
    },
  });
}

export function useVerifiedCounselors(filters: CounselorFilterOptions) {
  return useQuery({
    queryKey: queryKeys.wellbeing.counselors(filters),
    queryFn: () => fetchVerifiedCounselors(filters),
  });
}

export function useCounselorBookings(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.wellbeing.bookings(userId ?? ''),
    queryFn: () => fetchCounselorBookings(userId!),
    enabled: Boolean(userId),
  });
}

export function useCreateCounselorBooking(userId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCounselorBookingInput) =>
      createCounselorBooking(userId!, input),
    onSuccess: (booking) => {
      if (!userId) {
        return;
      }
      client.setQueryData<CounselorBooking[]>(
        queryKeys.wellbeing.bookings(userId),
        (prev) => [booking, ...(prev ?? [])],
      );
      void client.invalidateQueries({
        queryKey: queryKeys.wellbeing.bookings(userId),
      });
    },
  });
}

export function useCancelCounselorBooking(userId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (bookingId: string) => cancelCounselorBooking(bookingId, userId!),
    onSuccess: (updated) => {
      if (!userId) {
        return;
      }
      client.setQueryData<CounselorBooking[]>(
        queryKeys.wellbeing.bookings(userId),
        (prev) =>
          (prev ?? []).map((item) =>
            item.id === updated.id ? updated : item,
          ),
      );
      void client.invalidateQueries({
        queryKey: queryKeys.wellbeing.bookings(userId),
      });
    },
  });
}
