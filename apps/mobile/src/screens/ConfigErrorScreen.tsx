import { StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { colors, spacing } from '../theme';

/** Backend requested but the public config is incomplete: say so instead of faking data. */
export function ConfigErrorScreen() {
  return (
    <View style={styles.container} accessibilityRole='alert'>
      <BrandLogo size='medium' />
      <Text style={styles.title}>Configuration incomplète</Text>
      <Text style={styles.body}>
        Cette version demande le serveur TÉCAP, mais son adresse ou sa clé publique est absente.
        Aucune donnée fictive n’est affichée à la place.
      </Text>
      <Text style={styles.hint}>
        Renseigne EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_ANON_KEY, ou passe
        EXPO_PUBLIC_USE_SUPABASE à false pour le mode démo.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
    padding: spacing.xl,
    justifyContent: 'center',
    gap: spacing.md,
  },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', marginTop: spacing.lg },
  body: { color: colors.mutedStrong, fontSize: 15, lineHeight: 22 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
});
