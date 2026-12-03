import { useInfiniteQuery, useQuery, type QueryKey } from '@tanstack/react-query';
import { toServerFilters, type DiscoverFilters } from '../lib/discoveryFilters';
import { isBackendEnabled } from '../lib/runtime';
import {
  fetchDiscoverProfiles,
  fetchBlockedProfiles,
  fetchEntitlements,
  fetchOwnGallery,
  fetchProfileGallery,
  fetchEvents,
  fetchMyPasses,
  fetchMyVisitedPlaces,
  fetchPublicProfileDetails,
  fetchLikeQuota,
  fetchHotspots,
  fetchLaunchAreas,
  fetchConversationSummaries,
  fetchMatchProfile,
  listCatchRequests,
  fetchNotifications,
  fetchNotificationsPage,
  fetchOwnProfile,
  fetchOwnStatus,
  fetchPointsOfInterest,
  fetchZoneWaitlistStatus,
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

/** Without filters this is the plain list (Home, Sorties); Découvrir passes the person's filters. */
export function useDiscoverProfiles(filters?: DiscoverFilters) {
  const server = filters ? toServerFilters(filters) : {};
  return useBackendQuery(queryKeys.discoverList(server), () => fetchDiscoverProfiles(server));
}

export const useLikeQuota = () =>
  useBackendQuery(queryKeys.likeQuota, fetchLikeQuota, { staleTime: 15_000 });

/** The conversation list: last message, unread count, newest activity first. */
export const useConversations = () =>
  useBackendQuery(queryKeys.matches, fetchConversationSummaries, { staleTime: 15_000 });

/** Header of a conversation. Fails with ConversationUnavailableError when it is hidden. */
export const useMatchProfile = (matchId: string | undefined) =>
  useBackendQuery(queryKeys.matchProfile(matchId), () => fetchMatchProfile(matchId!), {
    enabled: Boolean(matchId),
    staleTime: 5 * 60_000,
  });

export const useCatchRequests = (matchId: string | undefined) =>
  useBackendQuery(queryKeys.catchRequests(matchId), () => listCatchRequests(matchId!), {
    enabled: Boolean(matchId),
    staleTime: 15_000,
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

/** The full notification list, loaded page by page for the "all notifications" screen. */
export const useNotificationPages = () =>
  useInfiniteQuery({
    queryKey: queryKeys.notificationPages,
    queryFn: ({ pageParam }) => fetchNotificationsPage(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: isBackendEnabled,
  });

export const useEntitlements = () =>
  useBackendQuery(queryKeys.entitlements, fetchEntitlements, { staleTime: 60_000 });

export const useWaitlistStatus = (citySlug: string) =>
  useBackendQuery(queryKeys.waitlist(citySlug), () => fetchZoneWaitlistStatus(citySlug));

/** The person's own photos with signed URLs, main photo first. */
export const useOwnGallery = () =>
  useBackendQuery(queryKeys.ownGallery, fetchOwnGallery, { staleTime: 30 * 60_000 });

/** Another person's gallery, as far as row-level security lets this person see it. */
export const useProfileGallery = (profileId: string | undefined) =>
  useBackendQuery(queryKeys.profileGallery(profileId), () => fetchProfileGallery(profileId!), {
    enabled: Boolean(profileId),
    staleTime: 30 * 60_000,
  });

export const usePublicProfileDetails = (profileId: string | undefined) =>
  useBackendQuery(queryKeys.publicDetails(profileId), () => fetchPublicProfileDetails(profileId!), {
    enabled: Boolean(profileId),
    staleTime: 5 * 60_000,
  });

export const useVisitedPlaces = () =>
  useBackendQuery(queryKeys.visitedPlaces, fetchMyVisitedPlaces, { staleTime: 5 * 60_000 });

export const useMyPasses = () => useBackendQuery(queryKeys.myPasses, fetchMyPasses);

export const useBlockedProfiles = () =>
  useBackendQuery(queryKeys.blockedProfiles, fetchBlockedProfiles);
