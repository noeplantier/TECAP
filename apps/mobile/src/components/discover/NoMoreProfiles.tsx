import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../theme';
import { NeonIcon } from '../NeonIcon';
import { PrimaryButton, SecondaryButton } from '../ui/Button';

/** Shown when the deck is empty: says why, and offers real next steps. */
export function NoMoreProfiles({
  filtersActive,
  refreshing,
  onRefresh,
  onEditFilters,
  onOpenOutings,
  onOpenHome,
}: {
  filtersActive: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onEditFilters: () => void;
  onOpenOutings: () => void;
  onOpenHome?: () => void;
}) {
  return (
    <View style={styles.box} testID='discover-empty'>
      <View style={styles.ringOuter}>
        <View style={styles.ringInner}>
          <NeonIcon name='moon-outline' size={38} tone='pink' />
        </View>
      </View>
      <Text style={styles.title} accessibilityRole='header'>
        Tu as tout vu pour le moment
      </Text>
      <Text style={styles.body}>
        {filtersActive
          ? 'Tes filtres sont actifs : en les élargissant, d’autres profils peuvent apparaître.'
          : 'De nouvelles personnes arrivent chaque jour. Reviens plus tard pour découvrir qui sort ce soir.'}
      </Text>
      <View style={styles.actions}>
        <PrimaryButton label='Qui sort ce soir ?' onPress={onOpenOutings} style={styles.wide} />
        <SecondaryButton
          label='Actualiser'
          busy={refreshing}
          busyLabel='Actualisation…'
          onPress={onRefresh}
          style={styles.wide}
        />
        {filtersActive ? (
          <Pressable onPress={onEditFilters} accessibilityRole='button' style={styles.link}>
            <Text style={styles.linkText}>Modifier mes filtres</Text>
          </Pressable>
        ) : null}
        {onOpenHome ? (
          <Pressable onPress={onOpenHome} accessibilityRole='button' style={styles.link}>
            <Text style={styles.linkText}>Retour à l’accueil</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    marginVertical: spacing.lg,
    gap: 10,
  },
  ringOuter: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pinkWash,
    borderWidth: 1,
    borderColor: colors.pinkSoft,
    marginBottom: 8,
  },
  ringInner: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.pink,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '900',
    textAlign: 'center',
  },
  body: {
    color: colors.mutedStrong,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  actions: { alignSelf: 'stretch', alignItems: 'center', gap: 8, marginTop: 14 },
  wide: { alignSelf: 'stretch', maxWidth: 340 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  linkText: { color: colors.pinkLight, fontWeight: '700', fontSize: 15 },
});
