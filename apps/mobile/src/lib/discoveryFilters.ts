import type { DemoProfile } from './seedProfiles';

/** Age and approximate-distance preferences. Distance never uses a precise position. */
export type DiscoverFilters = { minAge: number; maxAge: number; maxDistanceKm: number | null };

export const MIN_AGE = 18;
export const MAX_AGE = 99;
export const DISTANCE_CHOICES: ReadonlyArray<number | null> = [null, 5, 10, 20, 50];

export const DEFAULT_DISCOVER_FILTERS: DiscoverFilters = {
  minAge: MIN_AGE,
  maxAge: MAX_AGE,
  maxDistanceKm: null,
};

/** Keeps ages in range and the minimum at or below the maximum. */
export function normalizeFilters(filters: DiscoverFilters): DiscoverFilters {
  const minAge = Math.min(MAX_AGE, Math.max(MIN_AGE, Math.round(filters.minAge)));
  const maxAge = Math.min(MAX_AGE, Math.max(minAge, Math.round(filters.maxAge)));
  const maxDistanceKm =
    filters.maxDistanceKm !== null && DISTANCE_CHOICES.includes(filters.maxDistanceKm)
      ? filters.maxDistanceKm
      : null;
  return { minAge, maxAge, maxDistanceKm };
}

export function activeFilterCount(filters: DiscoverFilters): number {
  const f = normalizeFilters(filters);
  return (f.minAge > MIN_AGE || f.maxAge < MAX_AGE ? 1 : 0) + (f.maxDistanceKm !== null ? 1 : 0);
}

/** Only the bounds that actually narrow the search are sent to the server. */
export type ServerDiscoverFilters = {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
};

export function toServerFilters(filters: DiscoverFilters): ServerDiscoverFilters {
  const f = normalizeFilters(filters);
  return {
    ...(f.minAge > MIN_AGE ? { minAge: f.minAge } : {}),
    ...(f.maxAge < MAX_AGE ? { maxAge: f.maxAge } : {}),
    ...(f.maxDistanceKm !== null ? { maxDistanceKm: f.maxDistanceKm } : {}),
  };
}

function demoDistanceKm(distance: string): number | undefined {
  const value = Number.parseFloat(distance.replace(',', '.'));
  if (!Number.isFinite(value)) return undefined;
  return /m\s*$/i.test(distance.trim()) && !/km/i.test(distance) ? value / 1000 : value;
}

/** Demo mode only: the server applies the same filters in backend mode. */
export function applyDemoFilters(profiles: DemoProfile[], filters: DiscoverFilters): DemoProfile[] {
  const f = normalizeFilters(filters);
  return profiles.filter((profile) => {
    if (profile.age < f.minAge || profile.age > f.maxAge) return false;
    if (f.maxDistanceKm === null) return true;
    const km = demoDistanceKm(profile.distance);
    return km === undefined || km <= f.maxDistanceKm;
  });
}
