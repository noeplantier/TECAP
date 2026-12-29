import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { DemoProfile } from '../lib/demo';
import { recordSwipe, type SwipeDirection } from '../services';
import { queryKeys } from './queryKeys';

export type SwipeOutcome =
  | { status: 'recorded'; matched: boolean; newMatch: boolean; matchId?: string }
  /** The 25 free likes of the rolling 24 h window are used. The card is back in the deck. */
  | { status: 'quota_reached' }
  /** The server refused for a reason that makes the profile moot (blocked, hidden, gone). */
  | { status: 'unavailable'; reason?: string };

function removeFromDeck(queryClient: QueryClient, profileId: string) {
  queryClient.setQueriesData<DemoProfile[]>({ queryKey: queryKeys.discover }, (old) =>
    old ? old.filter((profile) => profile.id !== profileId) : old,
  );
}

function putBackInDeck(queryClient: QueryClient, profile: DemoProfile) {
  queryClient.setQueriesData<DemoProfile[]>({ queryKey: queryKeys.discover }, (old) =>
    old && !old.some((item) => item.id === profile.id) ? [profile, ...old] : old,
  );
}

/**
 * The single business action behind a swipe and the matching button. The card leaves the deck
 * right away (optimistic) and comes back if the server did not record the action.
 *
 * - Double gesture: a second call for a profile that is already being sent returns the same
 *   promise, so the server is called once. The server is idempotent as well.
 * - Quota: a refused like puts the card back and reports `quota_reached`; a dislike is free.
 * - Network failure: the card is put back and the error is thrown, never reported as success.
 */
export function useSwipe() {
  const queryClient = useQueryClient();
  const inFlight = useRef(new Map<string, Promise<SwipeOutcome>>());
  const [pendingIds, setPendingIds] = useState<string[]>([]);

  const swipe = useCallback(
    (profile: DemoProfile, direction: SwipeDirection): Promise<SwipeOutcome> => {
      const existing = inFlight.current.get(profile.id);
      if (existing) return existing;
      const run = async (): Promise<SwipeOutcome> => {
        removeFromDeck(queryClient, profile.id);
        try {
          const result = await recordSwipe(profile.id, direction);
          if (!result.allowed) {
            if (result.reason === 'daily_limit') {
              putBackInDeck(queryClient, profile);
              void queryClient.invalidateQueries({ queryKey: queryKeys.likeQuota });
              return { status: 'quota_reached' };
            }
            return { status: 'unavailable', reason: result.reason };
          }
          if (direction === 'like')
            void queryClient.invalidateQueries({ queryKey: queryKeys.likeQuota });
          if (result.matched) void queryClient.invalidateQueries({ queryKey: queryKeys.matches });
          return {
            status: 'recorded',
            matched: result.matched,
            // "already_recorded" means this swipe was sent before: do not celebrate twice.
            newMatch: result.matched && result.reason === 'recorded',
            matchId: result.matchId,
          };
        } catch (error) {
          putBackInDeck(queryClient, profile);
          throw error;
        }
      };
      setPendingIds((ids) => [...ids, profile.id]);
      const promise = run().finally(() => {
        inFlight.current.delete(profile.id);
        setPendingIds((ids) => ids.filter((id) => id !== profile.id));
      });
      inFlight.current.set(profile.id, promise);
      return promise;
    },
    [queryClient],
  );

  return { swipe, pendingIds };
}

/**
 * A profile the person opened from the deck, read from the cached lists (no extra request, no
 * invented stand-in). Undefined when it is not cached: the screen must say so honestly.
 */
export function useDeckProfile(profileId: string | undefined): DemoProfile | undefined {
  const queryClient = useQueryClient();
  return useMemo(
    () =>
      queryClient
        .getQueriesData<DemoProfile[]>({ queryKey: queryKeys.discover })
        .flatMap(([, profiles]) => profiles ?? [])
        .find((profile) => profile.id === profileId),
    [profileId, queryClient],
  );
}
