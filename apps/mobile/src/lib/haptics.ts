import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * A short tap felt in the hand when a choice is made. Native only, and never able to break an
 * action: a device without haptics is silently ignored.
 */
export function tapFeedback(kind: 'light' | 'medium' | 'success' = 'light'): void {
  if (Platform.OS === 'web') return;
  try {
    const run =
      kind === 'success'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : Haptics.impactAsync(
            kind === 'medium'
              ? Haptics.ImpactFeedbackStyle.Medium
              : Haptics.ImpactFeedbackStyle.Light,
          );
    void run?.catch(() => undefined);
  } catch {
    // No haptics here.
  }
}
