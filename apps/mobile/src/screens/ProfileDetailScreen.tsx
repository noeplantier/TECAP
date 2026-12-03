import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ProfileStory } from '../components/profile/ProfileStory';
import { SafetyMenu } from '../components/SafetyMenu';
import { EmptyState } from '../components/StateViews';
import { useDeckProfile, useProfileGallery, usePublicProfileDetails, useSwipe } from '../hooks';
import { demoProfiles } from '../lib/demo';
import { storyPhotos } from '../lib/profileStory';
import { isBackendEnabled } from '../lib/runtime';
import { goToShop } from '../navigation/routes';
import { describeError } from '../services';
import { useAppStore } from '../state/useAppStore';
import { colors, glow, radius, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type Route = { params?: { profileId?: string } };

export function ProfileDetailScreen({
  navigation,
  route,
}: {
  navigation: Navigation;
  route: Route;
}) {
  const profileId = route.params?.profileId;
  const deckProfile = useDeckProfile(profileId);
  // Backend mode never shows a stand-in profile: if it is not in the cached lists, say so.
  const profile = isBackendEnabled
    ? deckProfile
    : (demoProfiles.find((item) => item.id === profileId) ?? demoProfiles[0]);
  const galleryQuery = useProfileGallery(isBackendEnabled ? profileId : undefined);
  const details = usePublicProfileDetails(isBackendEnabled ? profileId : undefined);
  const likeProfile = useAppStore((state) => state.likeProfile);
  const { swipe } = useSwipe();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const goBack = () => navigation.goBack?.();

  if (!profile)
    return (
      <View style={styles.missing}>
        <Pressable
          onPress={goBack}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.iconButton}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <EmptyState
          icon='!'
          title='Profil indisponible'
          body='Ce profil n’est plus dans ta pile. Retourne à Découvrir pour en voir d’autres.'
          action={{ label: 'Retour', onPress: goBack }}
        />
      </View>
    );

  const onLike = async () => {
    setNotice(null);
    if (!isBackendEnabled) {
      const result = likeProfile(profile.id, profile.willMatchOnLike);
      if (!result.allowed) goToShop(navigation);
      else if (result.matched) navigation.navigate('Match');
      else goBack();
      return;
    }
    try {
      const outcome = await swipe(profile, 'like');
      if (outcome.status === 'quota_reached')
        setNotice('Tes 25 likes gratuits sont utilisés. Reviens plus tard ou découvre Premium.');
      else if (outcome.status === 'unavailable') {
        setNotice('Ce profil n’est plus disponible.');
      } else if (outcome.newMatch)
        navigation.navigate('Match', {
          matchId: outcome.matchId,
          profileId: profile.id,
          profileName: profile.name,
          profilePhoto: profile.photo,
        });
      else goBack();
    } catch (error) {
      setNotice(`${describeError(error).message} Ton like n’a pas été enregistré.`);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.iconButton}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>FICHE PROFIL</Text>
        <Pressable
          onPress={() => setMenuOpen(true)}
          accessibilityRole='button'
          accessibilityLabel='Options : signaler ou bloquer'
          style={styles.iconButton}
        >
          <Text style={styles.more}>•••</Text>
        </Pressable>
      </View>
      <ProfileStory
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
        photos={storyPhotos(
          profile.photo || undefined,
          isBackendEnabled
            ? (galleryQuery.data ?? [])
            : (profile.gallery ?? []).map((url) => ({ url, caption: '' })),
        )}
      />
      {notice ? (
        <Text style={styles.notice} accessibilityLiveRegion='polite'>
          {notice}
        </Text>
      ) : null}
      <Pressable
        onPress={() => void onLike()}
        style={[styles.primary, glow.pink]}
        accessibilityRole='button'
      >
        <Text style={styles.primaryText}>♡ J’aime</Text>
      </Pressable>
      {!isBackendEnabled ? (
        <Pressable
          onPress={() => navigation.navigate('Invitation')}
          style={styles.catchButton}
          accessibilityRole='button'
        >
          <Text style={styles.catchText}>✦ On se capte ce soir ?</Text>
        </Pressable>
      ) : null}
      <Text style={styles.safety}>
        Les lieux sont volontaires et approximatifs. Aucun GPS ni rendez-vous garanti.
      </Text>
      <SafetyMenu
        visible={menuOpen}
        profileId={profile.id}
        profileName={profile.name}
        onClose={() => setMenuOpen(false)}
        onBlocked={goBack}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: 28,
    paddingBottom: 30,
  },
  missing: { flex: 1, backgroundColor: colors.canvas, padding: spacing.lg, paddingTop: 28 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { color: colors.text, fontSize: 32 },
  headerTitle: { color: colors.mutedStrong, fontSize: 12, letterSpacing: 1.5, fontWeight: '900' },
  more: { color: colors.mutedStrong, fontSize: 18 },
  notice: { color: colors.goldLight, fontSize: 14, lineHeight: 20, marginTop: 16 },
  primary: {
    minHeight: 52,
    backgroundColor: colors.pink,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
  },
  primaryText: { color: colors.text, fontSize: 16, fontWeight: '900' },
  catchButton: {
    minHeight: 52,
    borderColor: colors.pink,
    borderWidth: 1,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 9,
  },
  catchText: { color: colors.text, fontSize: 15, fontWeight: '800' },
  safety: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 14 },
});
