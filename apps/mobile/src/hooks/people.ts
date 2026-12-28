import { useCallback, useMemo } from 'react';
import { demoProfiles, type DemoProfile } from '../lib/demo';
import { applyDemoFilters } from '../lib/discoveryFilters';
import { rankDiscoveryProfiles } from '../lib/discoveryRanking';
import { tapFeedback } from '../lib/haptics';
import { isBackendEnabled } from '../lib/runtime';
import { describeError, type SwipeDirection } from '../services';
import { useAppStore } from '../state/useAppStore';
import { useDiscoverProfiles } from './queries';
import { useSwipe } from './swipe';

/**
 * The people to meet, best first: the server's list (or the demo's), without those already
 * liked, passed or blocked.
 */
export function usePeople() {
  const filters = useAppStore((state) => state.discoverFilters);
  const liked = useAppStore((state) => state.likedProfileIds);
  const passed = useAppStore((state) => state.passedProfileIds);
  const blocked = useAppStore((state) => state.blockedProfileIds);
  const city = useAppStore((state) => state.city);
  const activityType = useAppStore((state) => state.outingStatus?.activityType);
  const remote = useDiscoverProfiles(filters);

  const people = useMemo(() => {
    const source = isBackendEnabled ? (remote.data ?? []) : applyDemoFilters(demoProfiles, filters);
    // The server already leaves out what was liked or passed.
    const excluded = new Set(isBackendEnabled ? blocked : [...liked, ...passed, ...blocked]);
    return rankDiscoveryProfiles(
      source.filter((profile) => !excluded.has(profile.id)),
      { city, activityType },
    );
  }, [activityType, blocked, city, filters, liked, passed, remote.data]);

  return { people, filters, remote };
}

export type Choice =
  { status: 'matched' | 'done' } | { status: 'refused'; message: string; quota?: boolean };

export const QUOTA_MESSAGE =
  'Tes 25 likes gratuits sont utilisés. Reviens plus tard ou passe en Premium.';

type Navigation = { navigate: (screen: string, params?: unknown) => void };

/** The one business action behind every like and pass button; a match opens its screen. */
export function useProfileActions(navigation: Navigation) {
  const likeProfile = useAppStore((state) => state.likeProfile);
  const passProfile = useAppStore((state) => state.passProfile);
  const { swipe, pendingIds } = useSwipe();

  const choose = useCallback(
    async (profile: DemoProfile, direction: SwipeDirection): Promise<Choice> => {
      tapFeedback(direction === 'like' ? 'medium' : 'light');
      const openMatch = (matchId?: string) =>
        navigation.navigate('Match', {
          matchId,
          profileId: profile.id,
          profileName: profile.name,
          profilePhoto: profile.photo,
          venue: profile.venue,
          status: profile.status,
        });

      if (!isBackendEnabled) {
        if (direction === 'pass') {
          passProfile(profile.id);
          return { status: 'done' };
        }
        const result = likeProfile(profile.id, profile.willMatchOnLike);
        if (!result.allowed) return { status: 'refused', message: QUOTA_MESSAGE, quota: true };
        if (!result.matched) return { status: 'done' };
        openMatch(`match-${profile.id}`);
        return { status: 'matched' };
      }

      try {
        const outcome = await swipe(profile, direction);
        if (outcome.status === 'quota_reached')
          return { status: 'refused', message: QUOTA_MESSAGE, quota: true };
        if (outcome.status === 'unavailable')
          return { status: 'refused', message: 'Ce profil n’est plus disponible.' };
        if (!outcome.newMatch) return { status: 'done' };
        openMatch(outcome.matchId);
        return { status: 'matched' };
      } catch (error) {
        return {
          status: 'refused',
          message: `${describeError(error).message} Ton choix n’a pas été enregistré.`,
        };
      }
    },
    [likeProfile, navigation, passProfile, swipe],
  );

  return { choose, busy: pendingIds.length > 0 };
}
