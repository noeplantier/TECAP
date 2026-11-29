import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';

/** Shown when the deck is empty: says why, and offers real next steps. */
export function NoMoreProfiles({
  filtersActive,
  refreshing,
  onRefresh,
  onEditFilters,
  onOpenOutings,
}: {
  filtersActive: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onEditFilters: () => void;
  onOpenOutings: () => void;
}) {
  return (
    <View style={styles.box} testID='discover-empty'>
      <Text style={styles.icon}>✦</Text>
      <Text style={styles.title}>Tu as fait le tour pour l’instant</Text>
      <Text style={styles.body}>
        {filtersActive
          ? 'Tes filtres sont actifs : en les élargissant, d’autres profils peuvent apparaître.'
          : 'De nouvelles personnes arrivent chaque jour. Reviens plus tard ou regarde qui sort ce soir.'}
      </Text>
      <Pressable
        onPress={onRefresh}
        disabled={refreshing}
        accessibilityRole='button'
        accessibilityState={{ disabled: refreshing, busy: refreshing }}
        style={[styles.primary, refreshing && styles.disabled]}
      >
        <Text style={styles.primaryText}>{refreshing ? 'Actualisation…' : 'Actualiser'}</Text>
      </Pressable>
      {filtersActive ? (
        <Pressable onPress={onEditFilters} accessibilityRole='button' style={styles.secondary}>
          <Text style={styles.secondaryText}>Modifier mes filtres</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={onOpenOutings} accessibilityRole='button' style={styles.secondary}>
        <Text style={styles.secondaryText}>Qui sort ce soir ?</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: 6 },
  icon: { color: colors.pink, fontSize: 42 },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 10,
  },
  body: {
    color: colors.mutedStrong,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 10,
  },
  primary: {
    minHeight: 48,
    minWidth: 180,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  primaryText: { color: colors.text, fontWeight: '900', fontSize: 16 },
  disabled: { opacity: 0.6 },
  secondary: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryText: { color: colors.pinkLight, fontWeight: '700', fontSize: 15 },
});
