import * as Location from 'expo-location';

export type HereResult =
  | { status: 'ok'; latitude: number; longitude: number }
  | { status: 'denied' }
  | { status: 'error'; message: string };

/**
 * The position of the device, for a partner standing in their own venue. Unlike the user location
 * (always rounded), a venue is a public place: its exact position is what makes the pin right.
 */
export async function locateVenueHere(): Promise<HereResult> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return { status: 'denied' };
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    return {
      status: 'ok',
      latitude: Math.round(position.coords.latitude * 1e6) / 1e6,
      longitude: Math.round(position.coords.longitude * 1e6) / 1e6,
    };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Position indisponible.',
    };
  }
}
