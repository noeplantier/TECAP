import { StyleSheet, Text, View } from 'react-native';
import { conversionOf, percent, type Totals } from '../../lib/figures';
import { colors, radius, spacing, typography } from '../../theme';

/** Scans, sign-ups, validated sign-ups and the share of scans that ended validated. */
export function FigureTiles({ totals, testID }: { totals: Totals; testID?: string }) {
  const tiles = [
    { key: 'scans', label: 'Scans', value: String(totals.scans) },
    { key: 'registrations', label: 'Préinscriptions', value: String(totals.registrations) },
    { key: 'validated', label: 'Validées', value: String(totals.validated) },
    { key: 'conversion', label: 'Conversion', value: percent(conversionOf(totals)) },
  ];
  return (
    <View style={styles.grid} testID={testID}>
      {tiles.map((tile) => (
        <View
          key={tile.key}
          style={styles.tile}
          accessible
          accessibilityLabel={`${tile.label} : ${tile.value}`}
        >
          <Text style={styles.value} testID={`${testID ?? 'tile'}-${tile.key}`}>
            {tile.value}
          </Text>
          <Text style={styles.label}>{tile.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 2,
  },
  value: { ...typography.title, color: colors.text },
  label: { ...typography.caption, color: colors.mutedStrong },
});
