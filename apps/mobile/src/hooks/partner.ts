import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isBackendEnabled } from '../lib/runtime';
import type { VenueDraft } from '../lib/pro';
import {
  addVenuePhoto,
  deleteVenueEvent,
  deleteVenueOffer,
  fetchEventInterest,
  fetchMyVenue,
  fetchPartnerFeed,
  fetchVenueEvents,
  fetchVenueOffers,
  removeVenueLogo,
  removeVenuePhoto,
  setVenueLogo,
  saveVenueEvent,
  saveVenueOffer,
  updateVenue,
  type EventInput,
  type OfferInput,
  type Venue,
} from '../services';
import { queryKeys } from './queryKeys';

/** The partner's venue; null for everyone else. Never runs outside backend mode. */
export const usePartnerVenue = () =>
  useQuery({
    queryKey: queryKeys.myVenue,
    queryFn: fetchMyVenue,
    enabled: isBackendEnabled,
    staleTime: 5 * 60_000,
  });

export const useVenueEvents = (venueId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.venueEvents(venueId),
    queryFn: () => fetchVenueEvents(venueId!),
    enabled: isBackendEnabled && Boolean(venueId),
  });

export const useVenueOffers = (venueId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.venueOffers(venueId),
    queryFn: () => fetchVenueOffers(venueId!),
    enabled: isBackendEnabled && Boolean(venueId),
  });

/** Partner content for users (events and offers). Empty, never invented, without a server. */
export const usePartnerFeed = (citySlug: string) =>
  useQuery({
    queryKey: queryKeys.partnerFeed(citySlug),
    queryFn: () => fetchPartnerFeed(citySlug),
    enabled: isBackendEnabled,
    staleTime: 60_000,
  });

export function useUpdateVenue(venueId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: VenueDraft) => updateVenue(venueId, draft),
    onSuccess: (venue) => queryClient.setQueryData(queryKeys.myVenue, venue),
  });
}

export function useAddVenuePhoto(venue: Pick<Venue, 'id' | 'photo_paths'>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { uri: string; mimeType?: string | null }) => addVenuePhoto(venue, input),
    onSuccess: (updated) => queryClient.setQueryData(queryKeys.myVenue, updated),
  });
}

export function useSetVenueLogo(venue: Pick<Venue, 'id' | 'logo_path'>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { uri: string; mimeType?: string | null }) => setVenueLogo(venue, input),
    onSuccess: (updated) => queryClient.setQueryData(queryKeys.myVenue, updated),
  });
}

export function useRemoveVenueLogo(venue: Pick<Venue, 'id' | 'logo_path'>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => removeVenueLogo(venue),
    onSuccess: (updated) => queryClient.setQueryData(queryKeys.myVenue, updated),
  });
}

/** Interest totals of the partner's own events. */
export const useEventInterest = (venueId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.eventInterest(venueId),
    queryFn: () => fetchEventInterest(venueId!),
    enabled: isBackendEnabled && Boolean(venueId),
  });

export function useRemoveVenuePhoto(venue: Pick<Venue, 'id' | 'photo_paths'>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => removeVenuePhoto(venue, path),
    onSuccess: (updated) => queryClient.setQueryData(queryKeys.myVenue, updated),
  });
}

function useRefreshPartnerContent(venueId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.venueEvents(venueId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.venueOffers(venueId) });
    void queryClient.invalidateQueries({ queryKey: ['partner-feed'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.events });
  };
}

export function useSaveVenueEvent(venueId: string) {
  const refresh = useRefreshPartnerContent(venueId);
  return useMutation({
    mutationFn: (input: EventInput) => saveVenueEvent(venueId, input),
    onSuccess: refresh,
  });
}

export function useDeleteVenueEvent(venueId: string) {
  const refresh = useRefreshPartnerContent(venueId);
  return useMutation({
    mutationFn: (eventId: string) => deleteVenueEvent(venueId, eventId),
    onSuccess: refresh,
  });
}

export function useSaveVenueOffer(venueId: string) {
  const refresh = useRefreshPartnerContent(venueId);
  return useMutation({
    mutationFn: (input: OfferInput) => saveVenueOffer(venueId, input),
    onSuccess: refresh,
  });
}

export function useDeleteVenueOffer(venueId: string) {
  const refresh = useRefreshPartnerContent(venueId);
  return useMutation({
    mutationFn: (offerId: string) => deleteVenueOffer(venueId, offerId),
    onSuccess: refresh,
  });
}
