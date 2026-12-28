import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { DemoProfile } from '../../lib/seedProfiles';
import { colors, glow, gradients, radius } from '../../theme';
import { NeonIcon } from '../NeonIcon';
import { Tappable } from '../ui/Tappable';

/** One person: the photo opens their page, the heart likes them without leaving the list. */
export function PersonTile({
  profile,
  wide = false,
  onOpen,
  onLike,
}: {
  profile: DemoProfile;
  wide?: boolean;
  onOpen: () => void;
  onLike: () => void;
}) {
  return (
    <View style={[styles.tile, wide && styles.wide]}>
      <Tappable
        onPress={onOpen}
        accessibilityLabel={`Voir le profil de ${profile.name}, ${profile.age} ans`}
        testID={`person-${profile.id}`}
        style={styles.open}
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
          colors={gradients.photoFade}
          locations={[0.45, 0.72, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.copy} pointerEvents='none'>
          <Text style={[styles.name, wide && styles.nameWide]} numberOfLines={1}>
            {profile.name}, {profile.age}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {profile.status || `${profile.city} · ${profile.distance}`}
          </Text>
        </View>
      </Tappable>
      <Tappable
        onPress={onLike}
        accessibilityLabel={`J’aime ${profile.name}`}
        testID={`like-${profile.id}`}
        style={styles.like}
      >
        <NeonIcon name='heart' size={18} tone='none' color={colors.onAccent} />
      </Tappable>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: '48.5%',
    aspectRatio: 0.76,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  wide: { width: '100%', aspectRatio: 1.25, borderWidth: 1, borderColor: colors.goldEdge },
  open: { flex: 1 },
  photo: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.gold, fontSize: 44, fontWeight: '700' },
  copy: { position: 'absolute', left: 12, right: 54, bottom: 10 },
  name: { color: colors.text, fontSize: 15, fontWeight: '700' },
  nameWide: { fontSize: 22 },
  meta: { color: colors.mutedStrong, fontSize: 12, marginTop: 2 },
  like: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pink,
    ...glow.pinkActive,
  },
});
