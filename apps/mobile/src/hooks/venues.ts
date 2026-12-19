import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EventInterestKind } from '@tecap/supabase-types';
import { isBackendEnabled } from '../lib/runtime';
import {
  fetchAgenda,
  fetchMyEventInterest,
  fetchPublishedVenues,
  fetchVenueSheet,
  setEventInterest,
} from '../services';
import { queryKeys } from './queryKeys';

/** Published partner venues of a city: the map markers and the venue lookup. */
export const usePublishedVenues = (citySlug: string) =>
  useQuery({
    queryKey: queryKeys.publishedVenues(citySlug),
    queryFn: () => fetchPublishedVenues(citySlug),
    enabled: isBackendEnabled && Boolean(citySlug),
    staleTime: 5 * 60_000,
  });

export const useAgenda = (citySlug: string) =>
  useQuery({
    queryKey: queryKeys.agenda(citySlug),
    queryFn: () => fetchAgenda(citySlug),
    enabled: isBackendEnabled && Boolean(citySlug),
  });

export const useVenueSheet = (venueId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.venueSheet(venueId),
    queryFn: () => fetchVenueSheet(venueId!),
    enabled: isBackendEnabled && Boolean(venueId),
  });

type InterestMap = Record<string, EventInterestKind>;

export const useMyEventInterest = () =>
  useQuery({
    queryKey: queryKeys.myInterest,
    queryFn: fetchMyEventInterest,
    enabled: isBackendEnabled,
    staleTime: 60_000,
  });

/**
 * "Ça m'intéresse" / "J'y vais". The new state shows at once; if the server refuses, the previous
 * state comes back (and the caller shows the error). One state per event, so the map holds a
 * single kind for each.
 */
export function useSetEventInterest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, kind }: { eventId: string; kind: EventInterestKind | null }) =>
      setEventInterest(eventId, kind),
    onMutate: async ({ eventId, kind }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.myInterest });
      const previous = queryClient.getQueryData<InterestMap>(queryKeys.myInterest);
      const next: InterestMap = { ...(previous ?? {}) };
      if (kind) next[eventId] = kind;
      else delete next[eventId];
      queryClient.setQueryData<InterestMap>(queryKeys.myInterest, next);
      return { previous };
    },
    onError: (_error, _variables, context) => {
      queryClient.setQueryData(queryKeys.myInterest, context?.previous ?? {});
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myInterest });
    },
  });
}
