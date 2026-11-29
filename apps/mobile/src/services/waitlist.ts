import { db } from './client';

export type ZoneWaitlistStatus = {
  citySlug: string;
  cityName: string;
  count: number;
  threshold: number;
  cityOpen: boolean;
};

function parseStatus(value: unknown): ZoneWaitlistStatus {
  if (typeof value !== 'object' || value === null) throw new Error('Réponse waitlist invalide.');
  const result = value as Record<string, unknown>;
  return {
    citySlug: String(result.citySlug ?? ''),
    cityName: String(result.cityName ?? ''),
    count: Number(result.count ?? 0),
    threshold: Number(result.threshold ?? 500),
    cityOpen: result.cityOpen === true,
  };
}

/** Aggregate counter of one launch zone. Anyone may read it; sign-ups themselves stay private. */
export async function fetchZoneWaitlistStatus(citySlug: string): Promise<ZoneWaitlistStatus> {
  const { data, error } = await db().rpc('get_zone_waitlist_status', { p_city_slug: citySlug });
  if (error) throw error;
  return parseStatus(data);
}

export async function joinZoneWaitlist(input: {
  citySlug: string;
  firstName: string;
  age: number;
  email: string;
}): Promise<ZoneWaitlistStatus> {
  const { data, error } = await db().rpc('join_zone_waitlist', {
    p_city_slug: input.citySlug,
    p_first_name: input.firstName,
    p_age: input.age,
    p_email: input.email,
    p_consent: true,
  });
  if (error) throw error;
  return parseStatus(data);
}
