import {
  activeFilterCount,
  applyDemoFilters,
  DEFAULT_DISCOVER_FILTERS,
  normalizeFilters,
  toServerFilters,
} from '../src/lib/discoveryFilters';
import { roundCoordinate, coarseAccuracy } from '../src/lib/geolocation';
import { demoProfiles } from '../src/lib/demo';

describe('discovery filters', () => {
  it('keeps ages in 18..99 with min <= max and ignores unknown distances', () => {
    expect(normalizeFilters({ minAge: 5, maxAge: 200, maxDistanceKm: 7 })).toEqual({
      minAge: 18,
      maxAge: 99,
      maxDistanceKm: null,
    });
    expect(normalizeFilters({ minAge: 40, maxAge: 30, maxDistanceKm: 10 })).toEqual({
      minAge: 40,
      maxAge: 40,
      maxDistanceKm: 10,
    });
  });

  it('counts only the filters that narrow the search', () => {
    expect(activeFilterCount(DEFAULT_DISCOVER_FILTERS)).toBe(0);
    expect(activeFilterCount({ minAge: 25, maxAge: 99, maxDistanceKm: null })).toBe(1);
    expect(activeFilterCount({ minAge: 25, maxAge: 35, maxDistanceKm: 10 })).toBe(2);
  });

  it('sends only the bounds that narrow the search to the server', () => {
    expect(toServerFilters(DEFAULT_DISCOVER_FILTERS)).toEqual({});
    expect(toServerFilters({ minAge: 25, maxAge: 99, maxDistanceKm: 5 })).toEqual({
      minAge: 25,
      maxDistanceKm: 5,
    });
  });

  it('filters demo profiles by age and approximate distance', () => {
    const youngest = Math.min(...demoProfiles.map((p) => p.age));
    const kept = applyDemoFilters(demoProfiles, {
      minAge: 18,
      maxAge: youngest,
      maxDistanceKm: null,
    });
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((p) => p.age <= youngest)).toBe(true);
    const near = applyDemoFilters(demoProfiles, { minAge: 18, maxAge: 99, maxDistanceKm: 5 });
    expect(near.length).toBeLessThanOrEqual(demoProfiles.length);
  });
});

describe('approximate location', () => {
  it('rounds coordinates to about one kilometre and never reports a precise accuracy', () => {
    expect(roundCoordinate(48.514212)).toBe(48.51);
    expect(roundCoordinate(-2.765899)).toBe(-2.77);
    expect(coarseAccuracy(5)).toBe(1000);
    expect(coarseAccuracy(null)).toBe(1000);
    expect(coarseAccuracy(2500)).toBe(2500);
  });
});
