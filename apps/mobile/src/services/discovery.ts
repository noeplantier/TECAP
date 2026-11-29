import type { DemoProfile } from '../lib/demo';
import type { ServerDiscoverFilters } from '../lib/discoveryFilters';
import { statusTypeLabel } from '../lib/outings';
import { db } from './client';
import { attachSignedPhotos } from './photos';

type DiscoveryCandidate = {
  profile_id: string;
  first_name: string;
  age: number;
  city: string;
  city_slug: string | null;
  bio: string;
  avatar_path: string | null;
  gender: string | null;
  seeking: string | null;
  score: number;
  score_reason: string;
  status_type: string | null;
  venue: string | null;
  status_expires_at: string | null;
  cursor_updated_at: string;
  distance_band: string | null;
};

/**
 * Maps a server candidate to the card model. A missing photo stays an empty string: we never
 * request a placeholder from a third-party service (that would leak the profile id).
 */
export function candidateToProfile(candidate: DiscoveryCandidate): DemoProfile {
  const photo = candidate.avatar_path ?? '';
  return {
    id: candidate.profile_id,
    name: candidate.first_name,
    age: candidate.age,
    city: candidate.city,
    gender: candidate.gender ?? 'non renseigné',
    seeking: candidate.seeking ?? 'rencontres respectueuses',
    bio: candidate.bio,
    interests: candidate.score_reason ? [candidate.score_reason] : [],
    tags: candidate.status_type ? [statusTypeLabel(candidate.status_type)] : [],
    status: candidate.status_type
      ? `${statusTypeLabel(candidate.status_type)}${candidate.venue ? ` · ${candidate.venue}` : ''}`
      : undefined,
    venue: candidate.venue ?? undefined,
    distance:
      candidate.distance_band ?? (candidate.city_slug ? `À ${candidate.city}` : 'Dans ta zone'),
    photo,
    gallery: photo ? [photo] : [],
    willMatchOnLike: false,
  };
}

export async function fetchDiscoverProfiles(
  filters: ServerDiscoverFilters = {},
  city?: string,
): Promise<DemoProfile[]> {
  const { data, error } = await db().rpc('get_discover_candidates', {
    p_city_slug: city,
    p_limit: 20,
    p_min_age: filters.minAge,
    p_max_age: filters.maxAge,
    p_max_distance_km: filters.maxDistanceKm,
  });
  if (error) throw error;
  if (!Array.isArray(data)) return [];
  return attachSignedPhotos((data as DiscoveryCandidate[]).map(candidateToProfile));
}

export type SwipeDirection = 'like' | 'pass';
export type SwipeResult = {
  allowed: boolean;
  matched: boolean;
  reason?: string;
  matchId?: string;
};

export async function recordSwipe(
  profileId: string,
  direction: SwipeDirection,
): Promise<SwipeResult> {
  const { data, error } = await db().rpc('record_swipe', {
    target_id: profileId,
    direction,
  });
  if (error) throw error;
  const result = (data ?? {}) as {
    allowed?: boolean;
    matched?: boolean;
    reason?: string;
    match_id?: string | null;
  };
  if (result.matched && result.reason === 'recorded' && result.match_id) {
    // Best effort: a missed push must never fail or hide a match that was really created.
    await db()
      .functions.invoke('send-social-push', { body: { type: 'match', matchId: result.match_id } })
      .catch(() => undefined);
  }
  return {
    allowed: result.allowed === true,
    matched: result.matched === true,
    reason: result.reason,
    matchId: result.match_id ?? undefined,
  };
}

export type LikeQuota = {
  premium: boolean;
  limit: number | null;
  used: number;
  remaining: number | null;
  resetsAt: string | null;
};

/** The server is the source of truth for the 25 likes / 24 h quota. */
export async function fetchLikeQuota(): Promise<LikeQuota> {
  const { data, error } = await db().rpc('get_like_quota');
  if (error) throw error;
  const quota = (data ?? {}) as Partial<LikeQuota>;
  return {
    premium: quota.premium === true,
    limit: typeof quota.limit === 'number' ? quota.limit : null,
    used: Number(quota.used ?? 0),
    remaining: typeof quota.remaining === 'number' ? quota.remaining : null,
    resetsAt: quota.resetsAt ?? null,
  };
}
