import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';

/** Still placeholders shaped like cards. No looping animation. */
export function LoadingSkeleton({
  rows = 3,
  label = 'Chargement…',
  testID = 'loading-skeleton',
}: {
  rows?: number;
  label?: string;
  testID?: string;
}) {
  return (
    <View
      style={styles.list}
      accessible
      accessibilityRole='progressbar'
      accessibilityLabel={label}
      testID={testID}
    >
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={styles.row} testID={`${testID}-row`}>
          <View style={styles.tile} />
          <View style={styles.lines}>
            <View style={[styles.line, styles.wide]} />
            <View style={[styles.line, styles.short]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  tile: { width: 48, height: 48, borderRadius: radius.icon, backgroundColor: colors.surfaceSoft },
  lines: { flex: 1, gap: spacing.xs },
  line: { height: 12, borderRadius: radius.sm, backgroundColor: colors.surfaceSoft },
  wide: { width: '72%' },
  short: { width: '44%' },
});
