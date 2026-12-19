import { useMemo } from 'react';
import { categoryLabel } from '../lib/pro';
import {
  demoPois,
  poiPhotoForCategory,
  SAINT_BRIEUC_CENTER,
  type PoiCategory,
  type TecapPoi,
} from '../lib/mapData';
import { isBackendEnabled } from '../lib/runtime';
import { useAppStore } from '../state/useAppStore';
import type { PointOfInterest } from '../services';
import { venuePhotoUrl, type PublicVenue } from '../services';
import { useLaunchAreas, useHotspots, usePointsOfInterest } from './queries';
import { usePublishedVenues } from './venues';

export function toCitySlug(name: string) {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'saint-brieuc'
  );
}

/** The slug of the city the user picked, as the venue and agenda queries need it. */
export function useActiveCitySlug(): string {
  const city = useAppStore((state) => state.city);
  const areas = useLaunchAreas();
  const area = areas.data?.find((item) => item.name === city) ?? areas.data?.[0];
  return area?.slug ?? toCitySlug(city);
}

/** A partner venue maps to the closest existing marker category; the others stay "events". */
const MARKER_CATEGORY: Record<string, PoiCategory> = {
  bar: 'bar',
  pub: 'bar',
  club: 'club',
  restaurant: 'restaurant',
  festival: 'concert',
};

/** Only venues that placed their pin are shown: nothing is positioned for them. */
export function venueToPoi(venue: PublicVenue, city: string): TecapPoi | null {
  if (venue.latitude === null || venue.longitude === null) return null;
  const label = categoryLabel(venue.category);
  return {
    id: `venue-${venue.id}`,
    venueId: venue.id,
    category: (venue.category && MARKER_CATEGORY[venue.category]) || 'tecap_event',
    name: venue.name,
    subtitle: label ? `${label} · partenaire` : 'Partenaire',
    description: venue.description || venue.vibe,
    latitude: Number(venue.latitude),
    longitude: Number(venue.longitude),
    city,
    citySlug: venue.city_slug,
    participantCount: 0,
    accent: 'gold',
    icon: '✦',
    action: 'outings',
    // Its own photo or none: never a stock picture that would pass for the real place.
    photoUrl: venue.photo_paths[0] ? venuePhotoUrl(venue.photo_paths[0]) : undefined,
  };
}

function backendPoiToTecap(poi: PointOfInterest, cityNameBySlug: Map<string, string>): TecapPoi {
  const media = poi as typeof poi & {
    photo_url?: string | null;
    image_url?: string | null;
  };
  return {
    id: poi.id,
    category: poi.category,
    name: poi.name,
    subtitle: poi.subtitle,
    description: poi.description,
    latitude: Number(poi.latitude),
    longitude: Number(poi.longitude),
    city:
      cityNameBySlug.get(poi.city_slug) ??
      (poi.city_slug === 'saint-brieuc' ? 'Saint-Brieuc' : poi.city_slug),
    citySlug: poi.city_slug,
    participantCount: poi.participant_count,
    accent: poi.accent,
    icon: poi.icon,
    isPremium: poi.is_premium,
    startsAt: poi.starts_at ?? undefined,
    action: poi.action,
    photoUrl: media.photo_url ?? media.image_url ?? poiPhotoForCategory(poi.category),
  };
}

/**
 * The points shown on the evening map of a city: the server's places and active zones, or the
 * demo places in demo mode. One source for the Home map and the expanded map.
 */
export function useMapPois(city: string) {
  const launchAreasQuery = useLaunchAreas();
  const activeArea =
    launchAreasQuery.data?.find((area) => area.name === city) ?? launchAreasQuery.data?.[0];
  const citySlug = activeArea?.slug ?? toCitySlug(city);
  const cityNameBySlug = useMemo(
    () => new Map((launchAreasQuery.data ?? []).map((area) => [area.slug, area.name])),
    [launchAreasQuery.data],
  );
  const poisQuery = usePointsOfInterest(citySlug);
  const hotspotsQuery = useHotspots(citySlug);
  const venuesQuery = usePublishedVenues(citySlug);
  const mapCenter = useMemo(
    () =>
      activeArea
        ? { latitude: Number(activeArea.center_lat), longitude: Number(activeArea.center_lng) }
        : SAINT_BRIEUC_CENTER,
    [activeArea],
  );
  const backendPois = useMemo(
    () => (poisQuery.data ?? []).map((poi) => backendPoiToTecap(poi, cityNameBySlug)),
    [poisQuery.data, cityNameBySlug],
  );
  const hotspotPois = useMemo(() => {
    if (!isBackendEnabled) return [];
    return (hotspotsQuery.data ?? []).map((hotspot, index): TecapPoi => ({
      id: `backend-hotspot-${hotspot.venue}-${hotspot.activityType}`,
      category: 'hotspot',
      name: hotspot.venue,
      subtitle: `${hotspot.memberCount} personnes · ${hotspot.activityType}`,
      description: 'Zone agrégée issue des statuts publics expirant ce soir.',
      latitude: mapCenter.latitude + ((index % 3) - 1) * 0.003,
      longitude: mapCenter.longitude + ((index % 3) - 1) * 0.004,
      city,
      citySlug,
      participantCount: hotspot.memberCount,
      accent: index % 2 ? 'magenta' : 'pink',
      icon: '◎',
      action: 'outings',
    }));
  }, [city, citySlug, hotspotsQuery.data, mapCenter.latitude, mapCenter.longitude]);
  const venuePois = useMemo(
    () =>
      (venuesQuery.data ?? []).flatMap((venue) => {
        const poi = venueToPoi(venue, cityNameBySlug.get(venue.city_slug) ?? city);
        return poi ? [poi] : [];
      }),
    [venuesQuery.data, cityNameBySlug, city],
  );
  const allPois = useMemo(() => {
    if (!isBackendEnabled) return demoPois;
    // A partner venue replaces a server place of the same name: one marker per place.
    const partnerNames = new Set(venuePois.map((poi) => poi.name.trim().toLowerCase()));
    const places = [
      ...venuePois,
      ...backendPois.filter((poi) => !partnerNames.has(poi.name.trim().toLowerCase())),
    ];
    if (!places.length) return hotspotPois;
    const knownNames = new Set(places.map((poi) => poi.name.trim().toLowerCase()));
    const extraHotspots = hotspotPois.filter(
      (hotspot) => !knownNames.has(hotspot.name.trim().toLowerCase()),
    );
    return [...places, ...extraHotspots];
  }, [backendPois, hotspotPois, venuePois]);
  return { launchAreasQuery, citySlug, mapCenter, pois: allPois, poisQuery, hotspotsQuery };
}
