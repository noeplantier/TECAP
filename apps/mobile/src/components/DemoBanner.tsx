import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isDemoMode } from '../lib/runtime';
import { colors } from '../theme';

/**
 * Keeps screens below the status bar / notch. In demo mode the banner already does it, so exactly
 * one of the two occupies the top inset and screens never add it themselves.
 */
export function TopInset({ visible = !isDemoMode }: { visible?: boolean }) {
  const insets = useSafeAreaInsets();
  if (!visible || insets.top === 0) return null;
  return <View style={{ height: insets.top, backgroundColor: colors.canvas }} testID='top-inset' />;
}

/** Thin, always-visible strip: in demo mode nothing is saved on a server and people are fictional. */
export function DemoBanner({ visible = isDemoMode }: { visible?: boolean }) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <View
      style={[styles.bar, { paddingTop: insets.top }]}
      accessibilityRole='text'
      accessibilityLabel='Mode démo : profils fictifs, rien n’est enregistré sur un serveur'
    >
      <Text style={styles.text} numberOfLines={1}>
        MODE DÉMO · profils fictifs · rien n’est enregistré
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surfaceStrong,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 4,
    paddingHorizontal: 12,
  },
  text: { color: colors.mutedStrong, fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
});
