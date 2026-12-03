import { StyleSheet, Text } from 'react-native';
import { colors, radius } from '../../theme';

/** A short label. It states a fact that exists in the data: never a made-up claim. */
export function Badge({
  label,
  tone = 'neutral',
  testID,
}: {
  label: string;
  tone?: 'neutral' | 'pink' | 'gold';
  testID?: string;
}) {
  return (
    <Text testID={testID} style={[styles.badge, styles[tone]]} numberOfLines={1}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  neutral: { color: colors.mutedStrong, backgroundColor: colors.surfaceSoft },
  pink: { color: colors.onAccent, backgroundColor: colors.pinkAction },
  gold: { color: colors.onGold, backgroundColor: colors.gold },
});
