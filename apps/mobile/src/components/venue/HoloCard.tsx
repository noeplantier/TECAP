import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { colors, glow, gradients, radius, spacing, typography } from '../../theme';

export type HoloVenue = {
  name: string;
  /** "Bar", "Club"… or an empty string. */
  category: string;
  vibe: string;
  city: string;
  photoUrl?: string;
  logoUrl?: string;
};

const clamp = (value: number) => {
  'worklet';
  return Math.max(-1, Math.min(1, value));
};

/** Where the iridescent band rests once it has swept in. */
const REST = 0.45;

/**
 * A partner venue as a golden holographic card: it tilts under a finger or a mouse, and a band
 * of light follows. It sweeps in once; nothing loops, and reduced motion keeps it still.
 */
export function HoloCard({
  venue,
  eyebrow = 'PARTENAIRE TÉCAP',
  highlight,
  distance,
  offers = 0,
  onPress,
  width,
  testID,
}: {
  venue: HoloVenue;
  eyebrow?: string;
  /** What is next there, taken from a published event. */
  highlight?: string;
  distance?: string;
  offers?: number;
  onPress?: () => void;
  width?: number;
  testID?: string;
}) {
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState({ width: width ?? 320, height: 216 });
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const sweep = useSharedValue(reduceMotion ? REST : -1.4);

  useEffect(() => {
    sweep.value = reduceMotion ? REST : withTiming(REST, { duration: 1100 });
  }, [reduceMotion, sweep]);

  const settle = () => {
    'worklet';
    tiltX.value = withSpring(0);
    tiltY.value = withSpring(0);
  };
  const lean = (x: number, y: number) => {
    'worklet';
    if (reduceMotion) return;
    tiltY.value = clamp(x);
    tiltX.value = clamp(-y);
  };
  // A sideways drag tilts the card; a vertical one still scrolls the page.
  const drag = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-10, 10])
    .onUpdate((event) => lean(event.translationX / 120, event.translationY / 120))
    .onFinalize(settle);
  const hover = Gesture.Hover()
    .onUpdate((event) => lean((event.x / size.width - 0.5) * 2, (event.y / size.height - 0.5) * 2))
    .onFinalize(settle);

  const tilt = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: `${tiltX.value * 9}deg` },
      { rotateY: `${tiltY.value * 12}deg` },
    ],
  }));
  const band = useAnimatedStyle(() => ({
    transform: [
      { translateX: (sweep.value + tiltY.value * 0.7) * size.width },
      { rotate: '18deg' },
    ],
  }));

  const facts = [venue.category, venue.city].filter(Boolean).join(' · ');
  const label = [venue.name, eyebrow, facts, highlight, distance].filter(Boolean).join(', ');

  return (
    <GestureDetector gesture={Gesture.Simultaneous(drag, hover)}>
      <Animated.View style={[styles.lift, width ? { width } : null, tilt]}>
        <Pressable
          onPress={onPress}
          disabled={!onPress}
          accessibilityRole={onPress ? 'button' : undefined}
          accessibilityLabel={label}
          testID={testID}
          onLayout={(event) => {
            const next = event.nativeEvent.layout;
            setSize({ width: next.width, height: next.height });
          }}
        >
          <LinearGradient
            colors={gradients.goldFoil}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.frame}
          >
            <View style={styles.face}>
              {venue.photoUrl ? (
                <Image
                  source={{ uri: venue.photoUrl }}
                  style={StyleSheet.absoluteFill}
                  resizeMode='cover'
                  accessible={false}
                />
              ) : null}
              <LinearGradient
                pointerEvents='none'
                colors={venue.photoUrl ? gradients.photoFade : gradients.holoBase}
                start={{ x: 0, y: 0 }}
                end={{ x: venue.photoUrl ? 0 : 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View pointerEvents='none' style={[styles.ring, styles.ringWide]} />
              <View pointerEvents='none' style={[styles.ring, styles.ringSmall]} />
              <Animated.View pointerEvents='none' style={[styles.band, band]}>
                <LinearGradient
                  colors={gradients.holoSheen}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>

              <View style={styles.top}>
                <LinearGradient
                  colors={gradients.goldFoil}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.seal}
                >
                  <Text style={styles.sealText} numberOfLines={1}>
                    ◆ {eyebrow}
                  </Text>
                </LinearGradient>
                {distance ? (
                  <Text style={styles.distance} numberOfLines={1}>
                    {distance}
                  </Text>
                ) : null}
              </View>

              <View style={styles.bottom}>
                <View style={styles.identity}>
                  <View style={styles.medal}>
                    {venue.logoUrl ? (
                      <Image
                        source={{ uri: venue.logoUrl }}
                        style={styles.logo}
                        accessible={false}
                      />
                    ) : (
                      <Text style={styles.monogram}>{venue.name.trim().charAt(0)}</Text>
                    )}
                  </View>
                  <View style={styles.naming}>
                    <Text style={styles.name} numberOfLines={2}>
                      {venue.name}
                    </Text>
                    {facts ? (
                      <Text style={styles.facts} numberOfLines={1}>
                        {facts}
                      </Text>
                    ) : null}
                  </View>
                </View>
                {venue.vibe ? (
                  <Text style={styles.vibe} numberOfLines={2}>
                    {venue.vibe}
                  </Text>
                ) : null}
                {highlight || offers > 0 || onPress ? (
                  <View style={styles.footer}>
                    <Text style={styles.highlight} numberOfLines={1}>
                      {highlight ??
                        (offers > 0 ? `${offers} offre${offers > 1 ? 's' : ''} en cours` : '')}
                    </Text>
                    {onPress ? <Text style={styles.go}>Voir ›</Text> : null}
                  </View>
                ) : null}
              </View>
            </View>
          </LinearGradient>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  lift: { borderRadius: radius.lg + 4, ...glow.goldHalo },
  frame: { borderRadius: radius.lg + 4, padding: 2 },
  face: {
    minHeight: 214,
    borderRadius: radius.lg + 2,
    overflow: 'hidden',
    backgroundColor: colors.holoInk,
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
  },
  ring: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: colors.goldSoft,
    borderRadius: radius.pill,
  },
  ringWide: { width: 230, height: 230, top: -110, right: -70 },
  ringSmall: { width: 130, height: 130, top: -60, right: -20 },
  band: { position: 'absolute', top: -60, bottom: -60, left: 0, width: '45%' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  seal: {
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  sealText: { color: colors.onGold, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  distance: {
    color: colors.text,
    ...typography.caption,
    fontWeight: '800',
    backgroundColor: colors.scrimStrong,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  bottom: { gap: spacing.xs },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  medal: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: colors.holoInk,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: { width: '100%', height: '100%' },
  monogram: { color: colors.gold, fontSize: 24, fontWeight: '900' },
  naming: { flex: 1 },
  name: { ...typography.title, color: colors.goldShine },
  facts: { ...typography.caption, color: colors.gold, fontWeight: '800' },
  vibe: { ...typography.bodySmall, color: colors.text },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.goldSoft,
  },
  highlight: { ...typography.bodySmall, color: colors.text, fontWeight: '800', flex: 1 },
  go: { ...typography.bodySmall, color: colors.gold, fontWeight: '900' },
});
