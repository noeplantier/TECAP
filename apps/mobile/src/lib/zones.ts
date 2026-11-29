/** Pilot launch zones. The server (`launch_areas`) remains the source of truth for `is_open`. */
export type PilotZone = { slug: string; name: string };

export const PILOT_ZONES: readonly PilotZone[] = [
  { slug: 'saint-brieuc', name: 'Saint-Brieuc' },
  { slug: 'guingamp', name: 'Guingamp' },
];

export const DEFAULT_ZONE: PilotZone = PILOT_ZONES[0]!;

export function zoneBySlug(slug: string | null | undefined): PilotZone | undefined {
  return PILOT_ZONES.find((zone) => zone.slug === slug);
}
