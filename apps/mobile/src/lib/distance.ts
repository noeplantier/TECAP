export type Position = { latitude: number; longitude: number };

/** Great-circle distance in kilometres. */
export function distanceKm(a: Position, b: Position): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The device position is rounded to about 1 km before use, so a distance is never given more
 * precisely than that.
 */
export function distanceLabel(km: number): string {
  return km < 1.5 ? 'à environ 1 km ou moins' : `à ≈ ${Math.round(km)} km`;
}
