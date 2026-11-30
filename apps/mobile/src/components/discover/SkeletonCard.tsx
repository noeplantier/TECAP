import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, radius } from '../../theme';

/** Placeholder with the card's shape while profiles load. Static when reduce-motion is on. */
export function SkeletonCard() {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    pulse.value = withRepeat(withTiming(0.55, { duration: 900 }), -1, true);
    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      style={[styles.card, style]}
      accessibilityRole='progressbar'
      accessibilityLabel='Chargement des profils'
      testID='discover-skeleton'
    >
      <View style={styles.lines}>
        <View style={[styles.line, { width: '55%', height: 26 }]} />
        <View style={[styles.line, { width: '38%' }]} />
        <View style={[styles.line, { width: '80%' }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'flex-end',
    padding: 18,
  },
  lines: { gap: 10 },
  line: { height: 14, borderRadius: 7, backgroundColor: colors.surfaceSoft },
});
