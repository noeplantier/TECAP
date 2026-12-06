import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isBackendEnabled } from '../lib/runtime';
import {
  anonymizePreregistration,
  createAdminVenue,
  fetchAdminVenueRecords,
  fetchGlobalCounter,
  fetchMyVenueStats,
  fetchVenueRanking,
  updateAdminVenue,
  type AdminVenueInput,
} from '../services';
import { queryKeys } from './queryKeys';

export const useGlobalCounter = (enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.globalCounter,
    queryFn: fetchGlobalCounter,
    enabled: isBackendEnabled && enabled,
  });

/** `from` is the start of the period (ISO) or undefined for everything. */
export const useVenueRanking = (enabled: boolean, from: string | undefined, city: string | null) =>
  useQuery({
    queryKey: queryKeys.venueRanking(from, city),
    queryFn: () => fetchVenueRanking({ from, citySlug: city ?? undefined }),
    enabled: isBackendEnabled && enabled,
  });

/** The partner's own figures: counts only, for the venues they belong to. */
export const useMyVenueStats = (from: string | undefined) =>
  useQuery({
    queryKey: queryKeys.myVenueStats(from),
    queryFn: () => fetchMyVenueStats({ from }),
    enabled: isBackendEnabled,
  });

export const useAdminVenueRecords = (enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.adminVenueRecords,
    queryFn: fetchAdminVenueRecords,
    enabled: isBackendEnabled && enabled,
  });

/** Create (no id) or update a venue, then refresh the lists that show it. */
export function useSaveAdminVenue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: AdminVenueInput }) =>
      id ? updateAdminVenue(id, input).then(() => id) : createAdminVenue(input),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminVenueRecords });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminVenues });
      void queryClient.invalidateQueries({ queryKey: ['admin-venue-ranking'] });
    },
  });
}

export function useAnonymizePreregistration() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => anonymizePreregistration(email),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.globalCounter });
    },
  });
}
