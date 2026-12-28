import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import { gradients, radius } from '../../theme';

/** The short pink-to-gold light under a heading. Decoration only: it says nothing. */
export function HudLine({ wide = false }: { wide?: boolean }) {
  return (
    <LinearGradient
      pointerEvents='none'
      colors={gradients.hudLine}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[styles.line, wide ? styles.wide : styles.short]}
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
    />
  );
}

const styles = StyleSheet.create({
  line: { borderRadius: radius.pill },
  short: { width: 56, height: 3, marginTop: 2 },
  wide: { alignSelf: 'stretch', height: 1 },
});
