import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { DemoProfile } from '../../lib/seedProfiles';
import { colors, glow, gradients, radius, typography } from '../../theme';
import { blur } from '../ui/tones';

/**
 * Full-bleed profile card: the photo dominates, text sits on a dark gradient. People without a
 * photo get their initial, never a broken image. The evening status is shown only when the
 * person chose to share it.
 */
export function ProfileCard({ profile }: { profile: DemoProfile }) {
  return (
    <View style={styles.card}>
      {profile.photo ? (
        <Image
          source={{ uri: profile.photo }}
          style={styles.photo}
          resizeMode='cover'
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={styles.noPhoto} testID='profile-card-no-photo'>
          <Text style={styles.initial}>{profile.name.slice(0, 1).toLocaleUpperCase('fr-FR')}</Text>
        </View>
      )}
      <LinearGradient
        pointerEvents='none'
        colors={gradients.photoFade}
        locations={[0.42, 0.7, 1]}
        style={StyleSheet.absoluteFill}
      />
      {profile.status ? (
        <View style={[styles.statusChip, blur(10)]}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText} numberOfLines={1}>
            {profile.status}
          </Text>
        </View>
      ) : null}
      <View style={styles.copy} pointerEvents='none'>
        <Text style={styles.name} numberOfLines={1}>
          {profile.name}, {profile.age}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {profile.city} · {profile.distance}
        </Text>
        {profile.bio ? (
          <Text style={styles.bio} numberOfLines={2}>
            {profile.bio}
          </Text>
        ) : null}
        {profile.tags.length ? (
          <View style={styles.tags}>
            {profile.tags.slice(0, 3).map((tag) => (
              <Text key={tag} style={styles.tag} numberOfLines={1}>
                {tag}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderColor: colors.pinkSoft,
    borderWidth: 1,
    ...glow.pink,
  },
  photo: { width: '100%', height: '100%' },
  noPhoto: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
  },
  initial: { color: colors.mutedStrong, fontSize: 96, fontWeight: '900' },
  statusChip: {
    position: 'absolute',
    left: 14,
    top: 14,
    right: 14,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: '88%',
    backgroundColor: colors.glass,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderColor: colors.lineBright,
    borderWidth: 1,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  statusText: { color: colors.text, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  copy: { position: 'absolute', left: 18, right: 18, bottom: 18 },
  name: { ...typography.display, color: colors.text },
  meta: { color: colors.mutedStrong, fontSize: 14, marginTop: 4 },
  bio: { color: colors.text, fontSize: 15, lineHeight: 21, marginTop: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  tag: {
    color: colors.text,
    backgroundColor: colors.overlay,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    overflow: 'hidden',
  },
});
