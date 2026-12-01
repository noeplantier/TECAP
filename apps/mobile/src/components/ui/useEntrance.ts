import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

/**
 * Opening animation shared by the sheets and modals: the backdrop fades in, the panel fades in
 * and either scales up (card) or rises (sheet). It is skipped when the person asked for reduced
 * motion.
 */
export function useEntrance(visible: boolean, kind: 'card' | 'sheet') {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = visible ? (reduceMotion ? 1 : withTiming(1, { duration: 200 })) : 0;
  }, [progress, reduceMotion, visible]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform:
      kind === 'card'
        ? [{ scale: 0.94 + 0.06 * progress.value }]
        : [{ translateY: 36 * (1 - progress.value) }],
  }));
  return { backdropStyle, panelStyle };
}
