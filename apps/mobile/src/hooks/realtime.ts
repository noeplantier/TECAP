import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { isBackendEnabled } from '../lib/runtime';
import {
  subscribeToTable,
  subscribeToConversation,
  subscribeToMessages,
  subscribeToNotifications,
  type AppNotification,
} from '../services';
import { queryKeys } from './queryKeys';

/** Refreshes one conversation (and the list and badge) when a message changes. */
export function useConversationRealtime(matchId: string | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isBackendEnabled || !matchId) return;
    return subscribeToConversation(matchId, () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.conversation(matchId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.matches });
      void queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages });
    });
  }, [matchId, queryClient]);
}

/** Keeps the Messages tab badge fresh while the tab bar is mounted. */
export function useUnreadRealtime() {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isBackendEnabled) return;
    return subscribeToMessages('unread-badge', () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages });
    });
  }, [queryClient]);
}

/** Calls `onInsert` for each new notification. The subscription is always torn down on unmount. */
export function useNotificationsRealtime(onInsert: (notification?: AppNotification) => void) {
  const queryClient = useQueryClient();
  const handler = useRef(onInsert);
  handler.current = onInsert;
  useEffect(() => {
    if (!isBackendEnabled) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void subscribeToNotifications((notification) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      handler.current(notification);
    })
      .then((unsubscribe) => {
        if (cancelled) unsubscribe();
        else cleanup = unsubscribe;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [queryClient]);
}

/** Refreshes map places and hotspots when they change. Bursts are merged into one refetch. */
export function useMapRealtime(citySlug: string | undefined, city: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isBackendEnabled || !citySlug) return;
    const pending = new Set<'poi' | 'hotspot'>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (kind: 'poi' | 'hotspot') => {
      pending.add(kind);
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        if (pending.has('poi'))
          void queryClient.invalidateQueries({ queryKey: queryKeys.pointsOfInterest(citySlug) });
        if (pending.has('hotspot'))
          void queryClient.invalidateQueries({ queryKey: queryKeys.hotspots(citySlug) });
        pending.clear();
      }, 250);
    };
    const offPois = subscribeToTable({
      channel: `tecap-map-pois-${citySlug}`,
      table: 'points_of_interest',
      filter: `city_slug=eq.${citySlug}`,
      onChange: () => schedule('poi'),
    });
    const offStatuses = subscribeToTable({
      channel: `tecap-map-statuses-${citySlug}`,
      table: 'evening_statuses',
      filter: `city=eq.${city}`,
      onChange: () => schedule('hotspot'),
    });
    return () => {
      if (timer) clearTimeout(timer);
      offPois();
      offStatuses();
    };
  }, [citySlug, city, queryClient]);
}
