import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { DemoProfile } from '../../lib/seedProfiles';
import { colors, gradients, radius } from '../../theme';

/**
 * The next people in the deck as small photo cards. One action per card: open the full profile.
 * Only people the server (or the demo) already offers: nothing is invented.
 */
export function UpNext({
  profiles,
  onOpen,
}: {
  profiles: DemoProfile[];
  onOpen: (profile: DemoProfile) => void;
}) {
  if (!profiles.length) return null;
  return (
    <View style={styles.section} testID='discover-up-next'>
      <Text style={styles.title} accessibilityRole='header'>
        À découvrir ensuite
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
      >
        {profiles.map((profile) => (
          <Pressable
            key={profile.id}
            onPress={() => onOpen(profile)}
            accessibilityRole='button'
            accessibilityLabel={`Voir le profil de ${profile.name}, ${profile.age} ans`}
            testID={`up-next-${profile.id}`}
            style={styles.card}
          >
            {profile.photo ? (
              <Image source={{ uri: profile.photo }} style={styles.photo} resizeMode='cover' />
            ) : (
              <View style={[styles.photo, styles.noPhoto]}>
                <Text style={styles.initial}>
                  {profile.name.slice(0, 1).toLocaleUpperCase('fr-FR')}
                </Text>
              </View>
            )}
            <LinearGradient
              pointerEvents='none'
              colors={gradients.cardOverlay}
              start={{ x: 0.5, y: 0.3 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.copy}>
              <Text style={styles.name} numberOfLines={1}>
                {profile.name}, {profile.age}
              </Text>
              {profile.status ? (
                <Text style={styles.status} numberOfLines={1}>
                  {profile.status}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  rail: { gap: 10, paddingRight: 8 },
  card: {
    width: 132,
    height: 176,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  photo: { width: '100%', height: '100%' },
  noPhoto: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
  },
  initial: { color: colors.mutedStrong, fontSize: 44, fontWeight: '900' },
  copy: { position: 'absolute', left: 10, right: 10, bottom: 10, gap: 2 },
  name: { color: colors.text, fontSize: 15, fontWeight: '900' },
  status: { color: colors.goldLight, fontSize: 12, fontWeight: '700' },
});
