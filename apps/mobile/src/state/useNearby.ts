import { create } from 'zustand';
import type { Position } from '../lib/distance';
import { requestApproximateLocation } from '../lib/geolocation';

type NearbyState = {
  status: 'idle' | 'locating' | 'ready' | 'denied' | 'error';
  position: Position | null;
  locate: () => Promise<void>;
  forget: () => void;
};

/**
 * The person's approximate position, only after they ask for it. Held in memory: never saved on
 * the device, never sent to the server, never visible to a venue.
 */
export const useNearby = create<NearbyState>((set, get) => ({
  status: 'idle',
  position: null,
  locate: async () => {
    if (get().status === 'locating') return;
    set({ status: 'locating' });
    const result = await requestApproximateLocation();
    if (result.status === 'granted') {
      set({
        status: 'ready',
        position: { latitude: result.latitude, longitude: result.longitude },
      });
    } else {
      set({ status: result.reason === 'permission' ? 'denied' : 'error', position: null });
    }
  },
  forget: () => set({ status: 'idle', position: null }),
}));
