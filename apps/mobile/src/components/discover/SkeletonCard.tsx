import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../../theme';

/** Placeholder with the card's shape while profiles load. Still: no looping animation. */
export function SkeletonCard() {
  return (
    <View
      style={styles.card}
      accessible
      accessibilityRole='progressbar'
      accessibilityLabel='Chargement des profils'
      testID='discover-skeleton'
    >
      <View style={styles.lines}>
        <View style={[styles.line, { width: '55%', height: 26 }]} />
        <View style={[styles.line, { width: '38%' }]} />
        <View style={[styles.line, { width: '80%' }]} />
      </View>
    </View>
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
