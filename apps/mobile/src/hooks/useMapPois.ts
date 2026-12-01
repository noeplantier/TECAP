import { useMemo } from 'react';
import { demoPois, poiPhotoForCategory, SAINT_BRIEUC_CENTER, type TecapPoi } from '../lib/mapData';
import { isBackendEnabled } from '../lib/runtime';
import type { PointOfInterest } from '../services';
import { useLaunchAreas, useHotspots, usePointsOfInterest } from './queries';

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
  const allPois = useMemo(() => {
    if (!isBackendEnabled) return demoPois;
    if (!backendPois.length) return hotspotPois;
    const knownNames = new Set(backendPois.map((poi) => poi.name.trim().toLowerCase()));
    const extraHotspots = hotspotPois.filter(
      (hotspot) => !knownNames.has(hotspot.name.trim().toLowerCase()),
    );
    return [...backendPois, ...extraHotspots];
  }, [backendPois, hotspotPois]);
  return { launchAreasQuery, citySlug, mapCenter, pois: allPois, poisQuery, hotspotsQuery };
}
