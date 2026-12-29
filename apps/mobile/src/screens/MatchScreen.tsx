import { useEffect } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Card, PrimaryButton, SecondaryButton, Tappable } from '../components/ui';
import { demoPhotos, demoProfiles } from '../lib/demo';
import { tapFeedback } from '../lib/haptics';
import { isBackendEnabled } from '../lib/runtime';
import { usePhotoUrl, useSelfSummary } from '../hooks';
import { goToHome, goToMessages, goToOutings, goToProfile, goToVenue } from '../navigation/routes';
import { useAppStore } from '../state/useAppStore';
import { colors, glow, gradients, spacing, typography } from '../theme';
import { BrandLogo } from '../components/BrandLogo';
import { NeonIcon, type NeonIconTone } from '../components/NeonIcon';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type MatchParams = {
  matchId?: string;
  profileId?: string;
  profileName?: string;
  profilePhoto?: string;
  venue?: string;
  status?: string;
};
type MatchRoute = { params?: MatchParams };

/** One short burst when the screen opens; nothing keeps moving afterwards. */
const BURST_MS = 650;
const celebration = [
  { angle: -2.6, tone: 'pink' as const, icon: 'heart' as const },
  { angle: -1.9, tone: 'gold' as const, icon: 'sparkles' as const },
  { angle: -1.25, tone: 'pink' as const, icon: 'heart' as const },
  { angle: -0.55, tone: 'gold' as const, icon: 'star' as const },
  { angle: 0.4, tone: 'pink' as const, icon: 'heart' as const },
  { angle: 2.7, tone: 'gold' as const, icon: 'sparkles' as const },
];

export function MatchScreen({ navigation, route }: { navigation: Navigation; route?: MatchRoute }) {
  const demoName = useAppStore((state) => state.profileFirstName);
  const selfProfileQuery = useSelfSummary();
  const selfRemotePhoto = usePhotoUrl(selfProfileQuery.data?.avatar_path);

  const demoMatched = isBackendEnabled
    ? undefined
    : (demoProfiles.find((profile) => profile.id === route?.params?.profileId) ?? demoProfiles[0]);
  const matchedName = route?.params?.profileName ?? demoMatched?.name ?? 'Votre match';
  const matchedPhoto = route?.params?.profilePhoto ?? demoMatched?.photo;
  const selfPhoto = isBackendEnabled ? selfRemotePhoto : demoPhotos.alex;
  const selfInitial = ((isBackendEnabled ? selfProfileQuery.data?.first_name : demoName) || 'T')
    .slice(0, 1)
    .toUpperCase();
  const matchedInitial = matchedName.slice(0, 1).toUpperCase();
  // Only what was really shared: no plan is ever assumed for either of them.
  const planVenue = route?.params?.venue ?? demoMatched?.venue;
  const sharedPlan = [route?.params?.status ?? demoMatched?.status, planVenue]
    .filter(Boolean)
    .join(' · ');
  const matchedId = route?.params?.profileId ?? demoMatched?.id;
  const matchId = route?.params?.matchId ?? (demoMatched ? `match-${demoMatched.id}` : undefined);

  const pulse = useSharedValue(0.86);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const reduceMotion = useReducedMotion();
  // One short pulse when the screen opens, then still: no permanent animation.
  useEffect(() => {
    tapFeedback('success');
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      pulse.value = 1;
      return;
    }
    pulse.value = withSequence(
      withTiming(1.12, { duration: 220 }),
      withTiming(1, { duration: 220 }),
    );
    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);

  const openChat = () => {
    if (matchId) {
      goToMessages(navigation, 'Conversation', { matchId });
    } else {
      goToMessages(navigation);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient pointerEvents='none' colors={gradients.violetAccent} style={styles.halo} />
      <View style={styles.header}>
        <Pressable
          onPress={() => (navigation.goBack ? navigation.goBack() : goToHome(navigation))}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.back}
        >
          <NeonIcon name='arrow-back' size={24} tone='none' color={colors.text} />
        </Pressable>
        <BrandLogo size='small' />
        <View style={styles.back} />
      </View>
      <View style={styles.content}>
        <View style={styles.faces}>
          {reduceMotion
            ? null
            : celebration.map((particle, index) => (
                <MatchSpark key={`${particle.icon}-${index}`} {...particle} index={index} />
              ))}
          {selfPhoto ? (
            <Image source={{ uri: selfPhoto }} style={[styles.faceImage, styles.faceOne]} />
          ) : (
            <View style={[styles.faceImage, styles.faceOne, styles.faceFallback]}>
              <Text style={styles.faceInitial}>{selfInitial}</Text>
            </View>
          )}
          <Tappable
            onPress={() => matchedId && goToProfile(navigation, matchedId, matchId)}
            disabled={!matchedId}
            accessibilityLabel={`Voir le profil de ${matchedName}`}
            style={[styles.faceImage, styles.faceTwo, styles.faceFallback]}
          >
            {matchedPhoto ? (
              <Image source={{ uri: matchedPhoto }} style={styles.faceFill} />
            ) : (
              <Text style={styles.faceInitial}>{matchedInitial}</Text>
            )}
          </Tappable>
          <Animated.View style={[styles.heartBadge, glow.pinkActive, pulseStyle]}>
            <NeonIcon name='heart' size={24} tone='none' color={colors.onAccent} />
          </Animated.View>
        </View>
        <Text style={styles.title} accessibilityRole='header'>
          C’est un match !
        </Text>
        <Text style={styles.subtitle}>{matchedName} t’a aussi liké·e. À toi d’écrire.</Text>
        {sharedPlan ? (
          <Tappable
            onPress={() => planVenue && goToVenue(navigation, planVenue)}
            disabled={!planVenue}
            accessibilityLabel={planVenue ? `Voir le lieu ${planVenue}` : sharedPlan}
            style={styles.planLink}
          >
            <Card tone='gold' style={styles.planCard} testID='match-plan'>
              <Text style={styles.planKicker}>
                CE SOIR, {matchedName.toLocaleUpperCase('fr-FR')}
              </Text>
              <Text style={styles.plan}>{sharedPlan}</Text>
              {planVenue ? <Text style={styles.planHint}>Voir le lieu ›</Text> : null}
            </Card>
          </Tappable>
        ) : null}
        <View style={styles.actions}>
          <PrimaryButton
            label='Envoyer un message'
            onPress={openChat}
            icon={
              <NeonIcon name='chatbubble-ellipses' size={19} tone='none' color={colors.onAccent} />
            }
          />
          <SecondaryButton label='Voir d’autres profils' onPress={() => goToOutings(navigation)} />
        </View>
      </View>
    </View>
  );
}

function MatchSpark({
  angle,
  index,
  tone,
  icon,
}: {
  angle: number;
  index: number;
  tone: NeonIconTone;
  icon: 'heart' | 'sparkles' | 'star';
}) {
  const progress = useSharedValue(0);
  const style = useAnimatedStyle(() => {
    const distance = 74 + index * 4;
    return {
      opacity: 1 - progress.value,
      transform: [
        { translateX: Math.cos(angle) * distance * progress.value },
        { translateY: Math.sin(angle) * distance * progress.value },
        { scale: 0.65 + progress.value * 0.5 },
      ],
    };
  });

  useEffect(() => {
    progress.value = withDelay(
      index * 30,
      withTiming(1, { duration: BURST_MS, easing: Easing.out(Easing.cubic) }),
    );
    return () => cancelAnimation(progress);
  }, [index, progress]);

  return (
    <Animated.View style={[styles.spark, style]}>
      <NeonIcon name={icon} size={index % 3 === 0 ? 20 : 15} tone={tone} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas, padding: spacing.lg },
  halo: { position: 'absolute', top: 0, left: 0, right: 0, height: 360 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  faces: { width: '100%', height: 170, alignItems: 'center', justifyContent: 'center' },
  faceImage: { width: 122, height: 122, borderRadius: 61, borderWidth: 3, position: 'absolute' },
  faceFallback: {
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceInitial: { color: colors.text, fontSize: 36, fontWeight: '700' },
  faceFill: { width: '100%', height: '100%', borderRadius: 58 },
  faceOne: { borderColor: colors.pink, left: '18%' },
  faceTwo: { borderColor: colors.gold, right: '18%' },
  heartBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.pinkAction,
    borderColor: colors.pink,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  spark: { position: 'absolute', zIndex: 3 },
  title: { ...typography.display, color: colors.text, textAlign: 'center' },
  subtitle: { ...typography.body, color: colors.mutedStrong, textAlign: 'center' },
  planLink: { alignSelf: 'stretch' },
  planCard: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.xs },
  planHint: { ...typography.caption, color: colors.gold },
  planKicker: { ...typography.eyebrow, color: colors.gold },
  plan: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.md },
});
