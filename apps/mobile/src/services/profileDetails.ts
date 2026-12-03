import { db } from './client';

export type PublicProfileDetails = {
  occupation: string;
  favoriteOuting: string;
  interests: string[];
  favoritePlaces: string[];
};

export type VisitedPlace = { venue: string; eventName: string; visitedAt: string };

const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** The optional info fields of someone this person is allowed to see; null otherwise. */
export async function fetchPublicProfileDetails(
  profileId: string,
): Promise<PublicProfileDetails | null> {
  const { data, error } = await db().rpc('get_public_profile_details', { p_profile: profileId });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
  if (!row) return null;
  return {
    occupation: text(row.occupation),
    favoriteOuting: text(row.favorite_outing),
    interests: strings(row.interests),
    favoritePlaces: strings(row.favorite_places),
  };
}

/** The person's own visits, taken from accepted pass scans only. Private. */
export async function fetchMyVisitedPlaces(): Promise<VisitedPlace[]> {
  const { data, error } = await db().rpc('get_my_visited_places');
  if (error) throw error;
  return (Array.isArray(data) ? data : []).map((entry) => {
    const row = entry as Record<string, unknown>;
    return {
      venue: text(row.venue),
      eventName: text(row.event_name),
      visitedAt: text(row.visited_at),
    };
  });
}
