import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import {
  createCounselorBooking,
  fetchCounselorBookings,
  fetchVerifiedCounselors,
  fetchWellbeingLogs,
  fetchWellbeingReports,
  generateWellbeingReport,
  saveDailyWellbeingLog,
} from '../api/wellbeingApi';
import type {
  CounselorFilterOptions,
  CreateCounselorBookingInput,
  UpsertWellbeingLogInput,
} from '../types';

export function useWellbeingLogs(userId: string | null, days = 14) {
  return useQuery({
    queryKey: queryKeys.wellbeing.logs(userId ?? ''),
    queryFn: () => fetchWellbeingLogs(days),
    enabled: Boolean(userId),
  });
}

export function useSaveWellbeingLog(userId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsertWellbeingLogInput) => saveDailyWellbeingLog(input),
    onSuccess: () => {
      if (userId) {
        void client.invalidateQueries({
          queryKey: queryKeys.wellbeing.logs(userId),
        });
      }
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

export function useGenerateWellbeingReport(userId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (windowDays: number = 14) => generateWellbeingReport(windowDays),
    onSuccess: () => {
      if (userId) {
        void client.invalidateQueries({
          queryKey: queryKeys.wellbeing.reports(userId),
        });
      }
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
    onSuccess: () => {
      if (userId) {
        void client.invalidateQueries({
          queryKey: queryKeys.wellbeing.bookings(userId),
        });
      }
    },
  });
}
