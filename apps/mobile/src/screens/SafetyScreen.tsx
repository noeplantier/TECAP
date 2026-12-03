import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, PrimaryButton, ScreenHeader, SecondaryButton } from '../components/ui';
import { goToMessages } from '../navigation/routes';
import { colors, spacing, typography } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };

const tips = [
  [
    'Choisis un lieu public',
    'Pour une première rencontre, privilégie un endroit fréquenté et garde ton autonomie.',
  ],
  [
    'Préviens une personne de confiance',
    'Partage ton plan et ton horaire approximatif avec un proche.',
  ],
  ['Écoute ton intuition', 'Tu peux annuler ou partir à tout moment, sans avoir à te justifier.'],
] as const;

/** French and European emergency numbers. */
const EMERGENCY = [
  { number: '17', label: 'Police' },
  { number: '15', label: 'SAMU' },
  { number: '18', label: 'Pompiers' },
] as const;

export function SafetyScreen({ navigation }: { navigation: Navigation }) {
  const [callError, setCallError] = useState<string | null>(null);
  const call = async (number: string) => {
    setCallError(null);
    try {
      await Linking.openURL(`tel:${number}`);
    } catch {
      setCallError(`Impossible de lancer l’appel ici. Compose le ${number} sur ton téléphone.`);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ScreenHeader
        kicker='SÉCURITÉ'
        title='Sécurité TÉCAP'
        subtitle='Les rencontres sont volontaires. Aucun rendez-vous n’est garanti.'
        onBack={() =>
          navigation.goBack ? navigation.goBack() : navigation.navigate('ProfileHome')
        }
      />

      <Card tone='pink' highlighted>
        <Text style={styles.cardTitle}>En cas d’urgence</Text>
        <Text style={styles.body}>
          TÉCAP ne remplace pas les services de secours. Le 112 fonctionne dans toute l’Europe.
        </Text>
        <PrimaryButton label='Appeler le 112' onPress={() => void call('112')} />
        <View style={styles.numbers}>
          {EMERGENCY.map((item) => (
            <SecondaryButton
              key={item.number}
              label={`${item.label} · ${item.number}`}
              onPress={() => void call(item.number)}
              style={styles.number}
            />
          ))}
        </View>
        {callError ? (
          <Text style={styles.error} accessibilityRole='alert'>
            {callError}
          </Text>
        ) : null}
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Signaler ou bloquer</Text>
        <Text style={styles.body}>
          Depuis une conversation ou une fiche, le menu « ••• » permet de signaler et de bloquer.
        </Text>
        <SecondaryButton
          tone='pink'
          label='Ouvrir mes conversations'
          onPress={() => goToMessages(navigation)}
        />
        <SecondaryButton
          label='Gérer les personnes bloquées'
          onPress={() => navigation.navigate('ProfileHome')}
        />
      </Card>

      {tips.map(([title, body]) => (
        <Card key={title}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingBottom: 120,
    gap: spacing.md,
  },
  cardTitle: { ...typography.cardTitle, color: colors.text },
  body: { ...typography.body, color: colors.mutedStrong },
  numbers: { gap: spacing.sm },
  number: { alignSelf: 'stretch' },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18 },
});
