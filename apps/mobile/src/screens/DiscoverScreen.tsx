import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BrandLogo } from '../components/BrandLogo';
import { FiltersSheet } from '../components/discover/FiltersSheet';
import { NoMoreProfiles } from '../components/discover/NoMoreProfiles';
import { ProfileCard } from '../components/discover/ProfileCard';
import { UpNext } from '../components/discover/UpNext';
import { PartnerFeed } from '../components/PartnerFeed';
import { QuotaBanner } from '../components/discover/QuotaBanner';
import { SkeletonCard } from '../components/discover/SkeletonCard';
import { NeonIcon } from '../components/NeonIcon';
import { ErrorState } from '../components/StateViews';
import {
  toCitySlug,
  useDiscoverProfiles,
  useLikeQuota,
  usePrefetchImages,
  useSwipe,
} from '../hooks';
import { demoPhotos, demoProfiles } from '../lib/demo';
import { rankDiscoveryProfiles } from '../lib/discoveryRanking';
import { activeFilterCount, applyDemoFilters } from '../lib/discoveryFilters';
import { isBackendEnabled } from '../lib/runtime';
import { goToDiscover, goToOutings, goToShop } from '../navigation/routes';
import { describeError, type SwipeDirection } from '../services';
import { useAppStore } from '../state/useAppStore';
import { colors, gradients, radius, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };

export function DiscoverScreen({ navigation }: { navigation: Navigation }) {
  const { width, height } = useWindowDimensions();
  const cardHeight = Math.round(Math.min(560, Math.max(400, height * 0.6)));
  const reduceMotion = useReducedMotion();
  const swipeThreshold = Math.min(140, Math.max(72, width * 0.28));
  const translateX = useSharedValue(0);
  const lock = useRef(false);
  const [swiping, setSwiping] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [quotaHit, setQuotaHit] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const filters = useAppStore((state) => state.discoverFilters);
  const setFilters = useAppStore((state) => state.setDiscoverFilters);
  const locationConsent = useAppStore((state) => state.locationConsent);
  const likedProfileIds = useAppStore((state) => state.likedProfileIds);
  const passedProfileIds = useAppStore((state) => state.passedProfileIds);
  const blockedProfileIds = useAppStore((state) => state.blockedProfileIds);
  const city = useAppStore((state) => state.city);
  const outingActivity = useAppStore((state) => state.outingStatus?.activityType);
  const subscription = useAppStore((state) => state.subscription);
  const demoLikesRemaining = useAppStore((state) => state.likesRemaining());
  const likeProfile = useAppStore((state) => state.likeProfile);
  const passProfile = useAppStore((state) => state.passProfile);

  const remote = useDiscoverProfiles(filters);
  const quota = useLikeQuota();
  const { swipe: sendSwipe, pendingIds } = useSwipe();

  const filterCount = activeFilterCount(filters);
  const isPremium = isBackendEnabled ? (quota.data?.premium ?? false) : subscription === 'premium';
  const likesLeft = isBackendEnabled ? quota.data?.remaining : demoLikesRemaining;
  const quotaExhausted = !isPremium && likesLeft === 0;

  const visibleProfiles = useMemo(() => {
    const source = isBackendEnabled ? (remote.data ?? []) : applyDemoFilters(demoProfiles, filters);
    const excluded = new Set(
      isBackendEnabled
        ? [...pendingIds, ...blockedProfileIds]
        : [...likedProfileIds, ...passedProfileIds, ...blockedProfileIds],
    );
    return rankDiscoveryProfiles(
      source.filter((profile) => !excluded.has(profile.id)),
      { city, activityType: outingActivity },
    );
  }, [
    blockedProfileIds,
    city,
    filters,
    likedProfileIds,
    outingActivity,
    passedProfileIds,
    pendingIds,
    remote.data,
  ]);
  const current = visibleProfiles[0];
  usePrefetchImages(visibleProfiles.slice(1, 4).map((profile) => profile.photo));

  // The server returns at most 20 profiles. When the deck runs out, ask once for the next batch;
  // if it is empty the "nothing left" state is shown instead of looping.
  const autoRefreshed = useRef(false);
  const refetchDeck = remote.refetch;
  useEffect(() => {
    if (current || pendingIds.length) {
      autoRefreshed.current = false;
      return;
    }
    if (!isBackendEnabled || !remote.isSuccess || remote.isFetching || autoRefreshed.current)
      return;
    autoRefreshed.current = true;
    void refetchDeck();
  }, [current, pendingIds.length, refetchDeck, remote.isFetching, remote.isSuccess]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { rotate: `${translateX.value / 22}deg` }],
  }));
  const likeLabelStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, translateX.value / 90)),
  }));
  const passLabelStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, -translateX.value / 90)),
  }));

  const snapBack = useCallback(() => {
    if (reduceMotion) translateX.value = 0;
    else translateX.value = withSpring(0, { damping: 20, stiffness: 210 });
  }, [reduceMotion, translateX]);

  const release = useCallback(() => {
    lock.current = false;
    setSwiping(false);
  }, []);

  const commit = useCallback(
    async (direction: SwipeDirection, profile: NonNullable<typeof current>) => {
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
        if (direction === 'pass') passProfile(profile.id);
        else {
          const result = likeProfile(profile.id, profile.willMatchOnLike);
          if (!result.allowed) {
            setQuotaHit(true);
            snapBack();
            release();
            return;
          }
          if (result.matched) openMatch(`match-${profile.id}`);
        }
        translateX.value = 0;
        release();
        return;
      }
      // Backend: the card leaves the deck at once; the server decides if it stays recorded.
      const sending = sendSwipe(profile, direction);
      translateX.value = 0;
      release();
      try {
        const outcome = await sending;
        if (outcome.status === 'quota_reached') setQuotaHit(true);
        else if (outcome.status === 'unavailable')
          setNotice('Ce profil n’est plus disponible, il a été retiré.');
        else if (outcome.newMatch) openMatch(outcome.matchId);
      } catch (error) {
        Alert.alert(
          'Action non enregistrée',
          `${describeError(error).message} Le profil est revenu dans ta pile.`,
        );
      }
    },
    [likeProfile, navigation, passProfile, release, sendSwipe, snapBack, translateX],
  );

  /** One entry point for the swipe gesture, the buttons and the screen-reader actions. */
  const act = useCallback(
    (direction: SwipeDirection) => {
      const profile = current;
      if (!profile || lock.current) return;
      if (direction === 'like' && quotaExhausted) {
        setQuotaHit(true);
        snapBack();
        return;
      }
      lock.current = true;
      setSwiping(true);
      cancelAnimation(translateX);
      if (reduceMotion) {
        void commit(direction, profile);
        return;
      }
      translateX.value = withTiming(
        direction === 'like' ? 520 : -520,
        { duration: 220, easing: Easing.out(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(commit)(direction, profile);
        },
      );
    },
    [commit, current, quotaExhausted, reduceMotion, snapBack, translateX],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!swiping)
        .activeOffsetX([-8, 8])
        .failOffsetY([-14, 14])
        .onUpdate((event) => {
          translateX.value = event.translationX;
        })
        .onEnd((event) => {
          if (Math.abs(event.translationX) >= swipeThreshold) {
            runOnJS(act)(event.translationX > 0 ? 'like' : 'pass');
          } else if (reduceMotion) {
            translateX.value = 0;
          } else {
            translateX.value = withSpring(0, { damping: 20, stiffness: 210 });
          }
        })
        .onFinalize((_event, success) => {
          if (!success) translateX.value = reduceMotion ? 0 : withSpring(0);
        }),
    [act, reduceMotion, swipeThreshold, swiping, translateX],
  );

  const quotaText = isPremium
    ? 'Likes illimités'
    : likesLeft === undefined || likesLeft === null
      ? 'Quota : 25 likes / 24 h'
      : `${likesLeft} like${likesLeft > 1 ? 's' : ''} restant${likesLeft > 1 ? 's' : ''} sur 25`;
  const waitingForFirstBatch =
    isBackendEnabled && !current && (remote.isLoading || remote.isFetching);

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Image
            source={{ uri: demoPhotos.homeBanner }}
            style={styles.heroPhoto}
            resizeMode='cover'
            accessible={false}
          />
          <LinearGradient
            pointerEvents='none'
            colors={['rgba(5,5,5,0.15)', 'rgba(5,5,5,0.4)', colors.canvas]}
            locations={[0, 0.5, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroTop}>
            <Pressable
              onPress={() => navigation.navigate('Home')}
              accessibilityRole='button'
              accessibilityLabel='Fermer'
              style={styles.iconButton}
            >
              <NeonIcon name='close' size={23} tone='none' color={colors.text} />
            </Pressable>
            <View style={styles.brandHeader}>
              <BrandLogo size='small' />
              <Text style={styles.eyebrow}>DÉCOUVRIR</Text>
            </View>
            <Pressable
              onPress={() => setFiltersOpen(true)}
              accessibilityRole='button'
              accessibilityLabel={
                filterCount
                  ? `Filtres, ${filterCount} actif${filterCount > 1 ? 's' : ''}`
                  : 'Filtres'
              }
              style={styles.iconButton}
            >
              <NeonIcon
                name='options-outline'
                size={23}
                tone='none'
                color={filterCount ? colors.pinkLight : colors.text}
              />
              {filterCount ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{filterCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
          <View style={styles.heroCopy}>
            <View style={styles.locationRow}>
              <NeonIcon name='location' size={18} tone='gold' />
              <Text style={styles.location} numberOfLines={1}>
                {city}
              </Text>
            </View>
            <Text style={styles.heroTitle}>Qui a envie de se capter ?</Text>
            <Text style={styles.heroSub}>
              {current
                ? `${visibleProfiles.length} personne${visibleProfiles.length > 1 ? 's' : ''} à découvrir`
                : 'Reviens bientôt, de nouvelles personnes arrivent chaque jour.'}
            </Text>
          </View>
        </View>

        <View style={styles.quotaRow}>
          <Text style={styles.quota}>{quotaText}</Text>
          {isPremium ? (
            <Text style={styles.premium}>Premium actif</Text>
          ) : (
            <Pressable
              onPress={() => goToShop(navigation)}
              accessibilityRole='button'
              style={styles.quotaLink}
            >
              <Text style={styles.quotaLinkText}>Voir Premium</Text>
            </Pressable>
          )}
        </View>
        {quotaHit || quotaExhausted ? (
          <QuotaBanner resetsAt={quota.data?.resetsAt} onOpenShop={() => goToShop(navigation)} />
        ) : null}
        {notice ? (
          <Text style={styles.notice} accessibilityLiveRegion='polite'>
            {notice}
          </Text>
        ) : null}

        {isBackendEnabled && remote.isError && !current ? (
          <ErrorState
            error={remote.error}
            title='Profils indisponibles'
            onRetry={() => void remote.refetch()}
          />
        ) : waitingForFirstBatch ? (
          <View style={{ height: cardHeight }}>
            <SkeletonCard />
          </View>
        ) : current ? (
          <View style={styles.deck}>
            <View style={{ height: cardHeight }}>
              <GestureDetector gesture={panGesture}>
                <Animated.View
                  style={[styles.card, cardStyle]}
                  accessible
                  accessibilityLabel={`Profil de ${current.name}, ${current.age} ans, ${current.city}${current.status ? `, ${current.status}` : ''}`}
                  accessibilityActions={[
                    { name: 'like', label: 'J’aime' },
                    { name: 'pass', label: 'Passer' },
                  ]}
                  onAccessibilityAction={(event) =>
                    act(event.nativeEvent.actionName === 'like' ? 'like' : 'pass')
                  }
                >
                  <ProfileCard profile={current} />
                  <Animated.View
                    pointerEvents='none'
                    style={[styles.swipeLabel, styles.likeLabel, likeLabelStyle]}
                  >
                    <Text style={styles.likeLabelText}>J’AIME</Text>
                  </Animated.View>
                  <Animated.View
                    pointerEvents='none'
                    style={[styles.swipeLabel, styles.passLabel, passLabelStyle]}
                  >
                    <Text style={styles.passLabelText}>PASSER</Text>
                  </Animated.View>
                </Animated.View>
              </GestureDetector>
            </View>
            <Pressable
              disabled={swiping}
              onPress={() => act('like')}
              accessibilityRole='button'
              accessibilityLabel={
                quotaExhausted ? 'J’aime, indisponible : likes gratuits utilisés' : 'J’aime'
              }
              accessibilityState={{ disabled: swiping || quotaExhausted }}
              testID='discover-like'
              style={({ pressed }) => [
                styles.primaryCta,
                quotaExhausted && styles.likeLocked,
                pressed && styles.pressed,
              ]}
            >
              <LinearGradient
                pointerEvents='none'
                colors={gradients.primaryCta}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <NeonIcon name='heart' size={22} tone='none' color={colors.text} />
              <Text style={styles.primaryCtaText} numberOfLines={1}>
                J’aime {current.name}
              </Text>
            </Pressable>
            <View style={styles.secondaryRow}>
              <Pressable
                disabled={swiping}
                onPress={() => act('pass')}
                accessibilityRole='button'
                accessibilityLabel='Passer'
                accessibilityState={{ disabled: swiping }}
                style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}
              >
                <Text style={styles.ghostText}>Passer</Text>
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate('ProfileDetail', { profileId: current.id })}
                accessibilityRole='button'
                style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}
              >
                <Text style={styles.ghostText}>Voir la fiche complète</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <NoMoreProfiles
            filtersActive={filterCount > 0}
            refreshing={isBackendEnabled && remote.isFetching}
            onRefresh={() => void remote.refetch()}
            onEditFilters={() => setFiltersOpen(true)}
            onOpenOutings={() => goToOutings(navigation)}
            onOpenHome={() => goToDiscover(navigation, 'Home')}
          />
        )}

        {visibleProfiles.length > 1 ? (
          <UpNext
            profiles={visibleProfiles.slice(1, 9)}
            onOpen={(profile) => navigation.navigate('ProfileDetail', { profileId: profile.id })}
          />
        ) : null}

        <PartnerFeed
          citySlug={toCitySlug(city)}
          navigation={navigation}
          variant='large'
          title='Chez nos partenaires'
        />
      </ScrollView>

      <FiltersSheet
        visible={filtersOpen}
        filters={filters}
        distanceAvailable={!isBackendEnabled || locationConsent === 'granted'}
        onApply={(next) => {
          setFilters(next);
          setFiltersOpen(false);
        }}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  container: { paddingHorizontal: spacing.md, paddingBottom: 130, gap: 16 },
  hero: {
    marginHorizontal: -spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    paddingBottom: 14,
    minHeight: 210,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  heroPhoto: { ...StyleSheet.absoluteFillObject, opacity: 0.8 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroCopy: { gap: 4, marginTop: 22 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  location: { color: colors.text, fontSize: 15, fontWeight: '800', maxWidth: 220 },
  heroTitle: {
    color: colors.text,
    fontSize: 28,
    lineHeight: 33,
    fontWeight: '900',
    fontStyle: 'italic',
  },
  heroSub: { color: colors.text, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.lineBright,
    backgroundColor: 'rgba(10,10,10,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.text, fontSize: 12, fontWeight: '900' },
  brandHeader: { alignItems: 'center', gap: 2 },
  eyebrow: { color: colors.goldLight, fontSize: 12, letterSpacing: 1.4, fontWeight: '900' },
  quotaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    backgroundColor: colors.goldWash,
  },
  quota: { color: colors.goldLight, fontSize: 13, fontWeight: '800' },
  quotaLink: { minHeight: 44, justifyContent: 'center' },
  quotaLinkText: {
    color: colors.goldLight,
    fontSize: 13,
    fontWeight: '900',
    textDecorationLine: 'underline',
  },
  premium: { color: colors.goldLight, fontSize: 13, fontWeight: '800' },
  notice: { color: colors.mutedStrong, fontSize: 13 },
  deck: { gap: 12 },
  card: { flex: 1 },
  swipeLabel: {
    position: 'absolute',
    top: 64,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 2,
    borderRadius: 9,
    backgroundColor: 'rgba(5,5,5,0.64)',
  },
  likeLabel: { left: 20, borderColor: colors.pink, transform: [{ rotate: '-12deg' }] },
  passLabel: { right: 20, borderColor: colors.text, transform: [{ rotate: '12deg' }] },
  likeLabelText: { color: colors.pinkLight, fontSize: 18, fontWeight: '900', letterSpacing: 1.2 },
  passLabelText: { color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: 1.2 },
  primaryCta: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.pink,
    paddingHorizontal: 20,
    overflow: 'hidden',
    shadowColor: colors.pink,
    shadowOpacity: 0.32,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  primaryCtaText: { color: colors.text, fontSize: 18, fontWeight: '900' },
  likeLocked: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.85 },
  secondaryRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  ghost: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  ghostText: { color: colors.mutedStrong, fontSize: 14, fontWeight: '700' },
});
