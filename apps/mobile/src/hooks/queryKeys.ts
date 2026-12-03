/** Single source of query keys, so invalidation never depends on a string typed in a screen. */
export const queryKeys = {
  ownProfile: ['own-profile'] as const,
  selfSummary: ['self-summary'] as const,
  ownGallery: ['own-gallery'] as const,
  profileGallery: (profileId: string | undefined) => ['profile-gallery', profileId] as const,
  blockedProfiles: ['blocked-profiles'] as const,
  photoUrl: (path: string | null | undefined) => ['photo-url', path] as const,
  /** Prefix of every discovery list, whatever its filters (used for invalidation). */
  discover: ['discover-profiles'] as const,
  discoverList: (filters: object) => ['discover-profiles', filters] as const,
  likeQuota: ['like-quota'] as const,
  /** Conversation list (summaries with last message and unread count). */
  matches: ['backend-matches'] as const,
  /** Paginated messages of one conversation. */
  messages: (matchId: string | undefined) => ['conversation-messages', matchId] as const,
  matchProfile: (matchId: string | undefined) => ['match-profile', matchId] as const,
  catchRequests: (matchId: string | undefined) => ['catch-requests', matchId] as const,
  unreadMessages: ['backend-unread-message-count'] as const,
  ownStatus: ['backend-evening-status'] as const,
  hotspots: (citySlug?: string) => ['backend-hotspots', citySlug] as const,
  hotspotsAll: ['backend-hotspots'] as const,
  pointsOfInterest: (citySlug?: string) => ['backend-points-of-interest', citySlug] as const,
  launchAreas: ['backend-launch-areas'] as const,
  events: ['backend-events'] as const,
  notifications: ['backend-notifications'] as const,
  notificationPages: ['backend-notifications', 'pages'] as const,
  entitlements: ['backend-entitlements'] as const,
  myVenue: ['pro-venue'] as const,
  venueEvents: (venueId: string | undefined) => ['pro-venue-events', venueId] as const,
  venueOffers: (venueId: string | undefined) => ['pro-venue-offers', venueId] as const,
  partnerFeed: (citySlug: string) => ['partner-feed', citySlug] as const,
  waitlist: (citySlug: string) => ['zone-waitlist', citySlug] as const,
};
