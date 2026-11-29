/**
 * Pilot launch zones. The server (`launch_areas`) stays the source of truth for which zone is
 * open; this list only decides which zones the app offers (sign-up choice, waitlist).
 * Configure it without code with EXPO_PUBLIC_PILOT_ZONES, e.g. "saint-brieuc,guingamp".
 */
export type PilotZone = { slug: string; name: string };

const KNOWN_ZONES: Record<string, PilotZone> = {
  'saint-brieuc': { slug: 'saint-brieuc', name: 'Saint-Brieuc' },
  guingamp: { slug: 'guingamp', name: 'Guingamp' },
};
const DEFAULT_SLUGS = ['saint-brieuc', 'guingamp'];

/** Unknown slugs are ignored; an empty or invalid value falls back to Saint-Brieuc and Guingamp. */
export function parsePilotZones(value: string | undefined): PilotZone[] {
  const zones = (value ?? '')
    .split(',')
    .map((slug) => slug.trim().toLowerCase())
    .flatMap((slug) => (KNOWN_ZONES[slug] ? [KNOWN_ZONES[slug]!] : []))
    .filter((zone, index, all) => all.findIndex((other) => other.slug === zone.slug) === index);
  return zones.length ? zones : DEFAULT_SLUGS.map((slug) => KNOWN_ZONES[slug]!);
}

export const PILOT_ZONES: readonly PilotZone[] = parsePilotZones(
  process.env.EXPO_PUBLIC_PILOT_ZONES,
);

export const DEFAULT_ZONE: PilotZone = PILOT_ZONES[0]!;

export function zoneBySlug(slug: string | null | undefined): PilotZone | undefined {
  return PILOT_ZONES.find((zone) => zone.slug === slug);
}

/** Zone names for sentences such as "Saint-Brieuc et Guingamp". */
export function pilotZoneNames(zones: readonly PilotZone[] = PILOT_ZONES): string {
  const names = zones.map((zone) => zone.name);
  return names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`;
}
