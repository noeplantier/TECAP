/** Single source of query keys, so invalidation never depends on a string typed in a screen. */
export const queryKeys = {
  ownProfile: ['own-profile'] as const,
  selfSummary: ['self-summary'] as const,
  photoUrl: (path: string | null | undefined) => ['photo-url', path] as const,
  /** Prefix of every discovery list, whatever its filters (used for invalidation). */
  discover: ['discover-profiles'] as const,
  discoverList: (filters: object) => ['discover-profiles', filters] as const,
  likeQuota: ['like-quota'] as const,
  matches: ['backend-matches'] as const,
  conversation: (matchId: string | undefined) => ['backend-conversation', matchId] as const,
  unreadMessages: ['backend-unread-message-count'] as const,
  ownStatus: ['backend-evening-status'] as const,
  hotspots: (citySlug?: string) => ['backend-hotspots', citySlug] as const,
  hotspotsAll: ['backend-hotspots'] as const,
  pointsOfInterest: (citySlug?: string) => ['backend-points-of-interest', citySlug] as const,
  launchAreas: ['backend-launch-areas'] as const,
  events: ['backend-events'] as const,
  notifications: ['backend-notifications'] as const,
  entitlements: ['backend-entitlements'] as const,
  waitlist: ['rennes-waitlist'] as const,
};
