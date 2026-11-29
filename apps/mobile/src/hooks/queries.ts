import { useQuery, type QueryKey } from '@tanstack/react-query';
import { isBackendEnabled } from '../lib/runtime';
import {
  fetchConversation,
  fetchDiscoverProfiles,
  fetchEntitlements,
  fetchEvents,
  fetchHotspots,
  fetchLaunchAreas,
  fetchMatches,
  fetchNotifications,
  fetchOwnProfile,
  fetchOwnStatus,
  fetchPointsOfInterest,
  fetchRennesWaitlistStatus,
  fetchSelfSummary,
  fetchUnreadMessageCount,
} from '../services';
import { queryKeys } from './queryKeys';

/** Every server read goes through here: it never runs outside backend mode. */
function useBackendQuery<T>(
  queryKey: QueryKey,
  queryFn: () => Promise<T>,
  options: { enabled?: boolean; staleTime?: number } = {},
) {
  return useQuery({
    queryKey,
    queryFn,
    enabled: isBackendEnabled && (options.enabled ?? true),
    staleTime: options.staleTime,
  });
}

export const useOwnProfile = () => useBackendQuery(queryKeys.ownProfile, fetchOwnProfile);

export const useSelfSummary = () =>
  useBackendQuery(queryKeys.selfSummary, fetchSelfSummary, { staleTime: 5 * 60_000 });

export const useDiscoverProfiles = () =>
  useBackendQuery(queryKeys.discover, () => fetchDiscoverProfiles());

export const useMatches = () => useBackendQuery(queryKeys.matches, fetchMatches);

export const useConversation = (matchId: string | undefined) =>
  useBackendQuery(queryKeys.conversation(matchId), () => fetchConversation(matchId!), {
    enabled: Boolean(matchId),
  });

export const useUnreadMessageCount = () =>
  useBackendQuery(queryKeys.unreadMessages, fetchUnreadMessageCount, { staleTime: 15_000 });

export const useOwnStatus = () => useBackendQuery(queryKeys.ownStatus, fetchOwnStatus);

export const useHotspots = (citySlug?: string) =>
  useBackendQuery(queryKeys.hotspots(citySlug), () => fetchHotspots(citySlug), {
    staleTime: 30_000,
  });

export const usePointsOfInterest = (citySlug?: string) =>
  useBackendQuery(queryKeys.pointsOfInterest(citySlug), () => fetchPointsOfInterest(citySlug), {
    staleTime: 5 * 60_000,
  });

export const useLaunchAreas = () =>
  useBackendQuery(queryKeys.launchAreas, fetchLaunchAreas, { staleTime: 10 * 60_000 });

export const useEvents = () => useBackendQuery(queryKeys.events, fetchEvents);

export const useNotifications = () => useBackendQuery(queryKeys.notifications, fetchNotifications);

export const useEntitlements = () =>
  useBackendQuery(queryKeys.entitlements, fetchEntitlements, { staleTime: 60_000 });

export const useWaitlistStatus = () =>
  useBackendQuery(queryKeys.waitlist, fetchRennesWaitlistStatus);
