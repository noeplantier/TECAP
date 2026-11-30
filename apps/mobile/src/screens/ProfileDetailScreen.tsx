import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafetyMenu } from '../components/SafetyMenu';
import { EmptyState } from '../components/StateViews';
import { useDeckProfile, useProfileGallery, useSwipe } from '../hooks';
import { demoProfiles } from '../lib/demo';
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
      {profile.photo ? (
        <Image source={{ uri: profile.photo }} style={styles.hero} />
      ) : (
        <View style={[styles.hero, styles.heroFallback]}>
          <Text style={styles.heroInitial}>{profile.name.slice(0, 1).toUpperCase()}</Text>
        </View>
      )}
      {(galleryQuery.data ?? []).filter((url) => url !== profile.photo).length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.gallery}
          testID='profile-gallery'
        >
          {(galleryQuery.data ?? [])
            .filter((url) => url !== profile.photo)
            .map((url) => (
              <Image key={url} source={{ uri: url }} style={styles.galleryPhoto} />
            ))}
        </ScrollView>
      ) : null}
      <Text style={styles.name}>
        {profile.name}, {profile.age}
      </Text>
      <Text style={styles.meta}>
        ⌖ {profile.city} · {profile.distance}
      </Text>
      {profile.status && (
        <View style={styles.status}>
          <Text style={styles.statusText}>● Ce soir · {profile.status}</Text>
          {profile.venue ? <Text style={styles.statusMeta}>{profile.venue}</Text> : null}
        </View>
      )}
      {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
      {profile.interests.length > 0 ? (
        <>
          <Text style={styles.section}>Ses centres d’intérêt</Text>
          <View style={styles.tags}>
            {profile.interests.map((interest) => (
              <Text key={interest} style={styles.tag}>
                {interest}
              </Text>
            ))}
          </View>
        </>
      ) : null}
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
  hero: { width: '100%', height: 330, borderRadius: radius.lg },
  heroFallback: {
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInitial: { color: colors.mutedStrong, fontSize: 96, fontWeight: '900' },
  gallery: { gap: 10, marginTop: 12 },
  galleryPhoto: { width: 96, height: 120, borderRadius: radius.md },
  name: { color: colors.text, fontSize: 28, fontWeight: '900', marginTop: 16 },
  meta: { color: colors.mutedStrong, fontSize: 14, marginTop: 5 },
  status: {
    backgroundColor: colors.pinkWash,
    borderColor: colors.pinkSoft,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 13,
    marginTop: 15,
  },
  statusText: { color: colors.pinkLight, fontSize: 14, fontWeight: '800' },
  statusMeta: { color: colors.mutedStrong, fontSize: 13, marginTop: 5 },
  bio: { color: colors.mutedStrong, fontSize: 15, lineHeight: 22, marginTop: 18 },
  section: { color: colors.text, fontSize: 16, fontWeight: '900', marginTop: 21 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 11 },
  tag: {
    color: colors.text,
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    overflow: 'hidden',
  },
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
