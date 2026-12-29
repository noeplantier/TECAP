import { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ProfileStory } from '../components/profile/ProfileStory';
import { SafetyMenu } from '../components/SafetyMenu';
import { PrimaryButton, SecondaryButton, Tappable } from '../components/ui';
import { EmptyState, LoadingState } from '../components/StateViews';
import {
  useDeckProfile,
  useLikeAllowance,
  useMatchProfile,
  usePeople,
  useProfileActions,
  useProfileGallery,
  usePublicProfileDetails,
} from '../hooks';
import { demoProfiles } from '../lib/demo';
import { storyPhotos } from '../lib/profileStory';
import { isBackendEnabled } from '../lib/runtime';
import { goToMessages, goToShop, goToVenue } from '../navigation/routes';
import type { SwipeDirection } from '../services';
import { useAppStore } from '../state/useAppStore';
import { colors, spacing } from '../theme';

type Navigation = {
  navigate: (screen: string, params?: unknown) => void;
  goBack?: () => void;
  setParams?: (params: object) => void;
};
type Route = { params?: { profileId?: string; matchId?: string } };

export function ProfileDetailScreen({
  navigation,
  route,
}: {
  navigation: Navigation;
  route: Route;
}) {
  const profileId = route.params?.profileId;
  const routeMatchId = route.params?.matchId;
  const deckProfile = useDeckProfile(profileId);
  // A match is no longer in the list to meet: their card comes with the conversation.
  const partner = useMatchProfile(isBackendEnabled && !deckProfile ? routeMatchId : undefined);
  // Backend mode never shows a stand-in profile: if it cannot be read, say so.
  const profile = isBackendEnabled
    ? (deckProfile ?? (partner.data?.id === profileId ? partner.data : undefined))
    : (demoProfiles.find((item) => item.id === profileId) ?? demoProfiles[0]);
  const demoMatch = useAppStore((state) =>
    state.matches.find((match) => match.profileId === profile?.id),
  );
  const matchId = isBackendEnabled ? routeMatchId : demoMatch?.id;
  const galleryQuery = useProfileGallery(isBackendEnabled ? profileId : undefined);
  const details = usePublicProfileDetails(isBackendEnabled ? profileId : undefined);
  const { people } = usePeople();
  const { choose, busy } = useProfileActions(navigation);
  const allowance = useLikeAllowance();
  const insets = useContext(SafeAreaInsetsContext);
  const scroll = useRef<ScrollView>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [quota, setQuota] = useState(false);
  const goBack = () => navigation.goBack?.();

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [profileId]);

  if (!profile)
    return (
      <View style={styles.missing}>
        {partner.isLoading && partner.fetchStatus !== 'idle' ? (
          <LoadingState label='Chargement du profil…' />
        ) : (
          <>
            <BackButton onPress={goBack} />
            <EmptyState
              icon='!'
              title='Profil indisponible'
              body='Ce profil n’est plus dans ta liste. Reviens en arrière pour en voir d’autres.'
              action={{ label: 'Retour', onPress: goBack }}
            />
          </>
        )}
      </View>
    );

  const index = people.findIndex((item) => item.id === profile.id);
  const previous = index > 0 ? people[index - 1] : undefined;
  const next = index >= 0 ? people[index + 1] : undefined;
  const show = (id: string) => {
    setNotice(null);
    setQuota(false);
    navigation.setParams?.({ profileId: id, matchId: undefined });
  };

  const decide = async (direction: SwipeDirection) => {
    // Read before the choice: it removes this person from the list.
    const after = next ?? people.find((item) => item.id !== profile.id);
    setNotice(null);
    setQuota(false);
    const result = await choose(profile, direction);
    if (result.status === 'refused') {
      setNotice(result.message);
      setQuota(Boolean(result.quota));
      return;
    }
    if (result.status === 'matched') return;
    if (after && navigation.setParams) {
      show(after.id);
      if (direction === 'like') setNotice(`Like envoyé à ${profile.name} ✦`);
    } else goBack();
  };

  return (
    <View style={styles.screen}>
      <ScrollView ref={scroll} contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <BackButton onPress={goBack} />
          <Text style={styles.headerTitle}>FICHE PROFIL</Text>
          <Tappable
            onPress={() => setMenuOpen(true)}
            accessibilityLabel='Options : signaler ou bloquer'
            style={styles.iconButton}
          >
            <Text style={styles.more}>•••</Text>
          </Tappable>
        </View>

        {!matchId && index >= 0 && people.length > 1 ? (
          <View style={styles.browse}>
            <Tappable
              onPress={() => previous && show(previous.id)}
              disabled={!previous}
              accessibilityLabel='Profil précédent'
              style={[styles.browseButton, !previous && styles.browseOff]}
            >
              <Text style={styles.browseText}>‹ Précédent</Text>
            </Tappable>
            <Text style={styles.count}>
              {index + 1} / {people.length}
            </Text>
            <Tappable
              onPress={() => next && show(next.id)}
              disabled={!next}
              accessibilityLabel='Profil suivant'
              style={[styles.browseButton, !next && styles.browseOff]}
            >
              <Text style={styles.browseText}>Suivant ›</Text>
            </Tappable>
          </View>
        ) : null}

        <ProfileStory
          key={profile.id}
          name={profile.name}
          age={profile.age}
          city={profile.city}
          distance={profile.distance}
          status={profile.status}
          venue={profile.venue}
          bio={profile.bio}
          occupation={details.data?.occupation}
          favoriteOuting={details.data?.favoriteOuting}
          interests={details.data?.interests.length ? details.data.interests : profile.interests}
          favoritePlaces={details.data?.favoritePlaces}
          onOpenPlace={(venue) => goToVenue(navigation, venue)}
          photos={storyPhotos(
            profile.photo || undefined,
            isBackendEnabled
              ? (galleryQuery.data ?? [])
              : (profile.gallery ?? []).map((url) => ({ url, caption: '' })),
          )}
        />
        {!isBackendEnabled ? (
          <SecondaryButton
            tone='pink'
            label='✦ On se capte ce soir ?'
            onPress={() =>
              navigation.navigate('Invitation', {
                matchId,
                profileId: profile.id,
                profileName: profile.name,
                profilePhoto: profile.photo,
                venue: profile.venue,
              })
            }
            style={styles.catchButton}
          />
        ) : null}
        <Text style={styles.safety}>
          Les lieux sont volontaires et approximatifs. Aucun GPS ni rendez-vous garanti.
        </Text>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets?.bottom ?? 0, 12) }]}>
        {notice ? (
          <Text style={styles.notice} accessibilityLiveRegion='polite'>
            {notice}
          </Text>
        ) : null}
        {quota ? (
          <SecondaryButton label='Voir Premium' onPress={() => goToShop(navigation)} />
        ) : null}
        {!matchId && allowance ? (
          <Text style={styles.allowance} testID='like-allowance'>
            {allowance}
          </Text>
        ) : null}
        {matchId ? (
          <PrimaryButton
            label='Envoyer un message'
            onPress={() => goToMessages(navigation, 'Conversation', { matchId })}
          />
        ) : (
          <View style={styles.actions}>
            <SecondaryButton
              label='✕ Passer'
              disabled={busy}
              onPress={() => void decide('pass')}
              style={styles.action}
            />
            <PrimaryButton
              label='♡ J’aime'
              busy={busy}
              onPress={() => void decide('like')}
              style={styles.action}
            />
          </View>
        )}
      </View>

      <SafetyMenu
        visible={menuOpen}
        profileId={profile.id}
        profileName={profile.name}
        onClose={() => setMenuOpen(false)}
        onBlocked={goBack}
      />
    </View>
  );
}

function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole='button'
      accessibilityLabel='Retour'
      style={styles.iconButton}
    >
      <Text style={styles.back}>‹</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  container: { padding: spacing.lg, paddingTop: 28, paddingBottom: 24 },
  missing: { flex: 1, backgroundColor: colors.canvas, padding: spacing.lg, paddingTop: 28 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { color: colors.text, fontSize: 32 },
  headerTitle: { color: colors.mutedStrong, fontSize: 12, letterSpacing: 1.5, fontWeight: '700' },
  more: { color: colors.mutedStrong, fontSize: 18 },
  browse: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  browseButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  browseOff: { opacity: 0.35 },
  browseText: { color: colors.gold, fontSize: 13, fontWeight: '700' },
  count: { color: colors.muted, fontSize: 12 },
  catchButton: { marginTop: 18 },
  safety: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 14 },
  bar: {
    gap: 8,
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.canvas,
  },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
  notice: { color: colors.goldLight, fontSize: 13, textAlign: 'center' },
  allowance: { color: colors.muted, fontSize: 12, textAlign: 'center' },
});
