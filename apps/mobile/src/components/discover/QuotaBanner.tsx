import { StyleSheet, Text, View } from 'react-native';
import { colors, typography } from '../../theme';
import { PrimaryButton } from '../ui/Button';
import { Card } from '../ui/Card';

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
    <View accessibilityRole='alert' testID='quota-banner'>
      <Card tone='gold' highlighted>
        <Text style={styles.title}>Tes 25 likes gratuits sont utilisés</Text>
        <Text style={styles.body}>
          {time ? `Un nouveau like sera possible vers ${time}. ` : ''}Tu peux continuer à passer des
          profils, c’est gratuit.
        </Text>
        <PrimaryButton tone='gold' label='Découvrir Premium' onPress={onOpenShop} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.cardTitle, color: colors.text },
  body: { ...typography.bodySmall, color: colors.mutedStrong },
});
