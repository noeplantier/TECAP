import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';

/** "HH:MM" in the person's locale, or null when the time is unknown or invalid. */
export function formatResetTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** Honest message when the free likes are used up; dislikes stay free. */
export function QuotaBanner({
  resetsAt,
  onOpenShop,
}: {
  resetsAt: string | null | undefined;
  onOpenShop: () => void;
}) {
  const time = formatResetTime(resetsAt);
  return (
    <View style={styles.box} accessibilityRole='alert' testID='quota-banner'>
      <Text style={styles.title}>Tes 25 likes gratuits sont utilisés</Text>
      <Text style={styles.body}>
        {time ? `Un nouveau like sera possible vers ${time}. ` : ''}Tu peux continuer à passer des
        profils, c’est gratuit.
      </Text>
      <Pressable onPress={onOpenShop} accessibilityRole='button' style={styles.link}>
        <Text style={styles.linkText}>Découvrir Premium</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.md,
    borderColor: colors.line,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  title: { color: colors.text, fontWeight: '800', fontSize: 14 },
  body: { color: colors.mutedStrong, fontSize: 13, lineHeight: 19, marginTop: 4 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: colors.goldLight, fontWeight: '800', fontSize: 14 },
});
