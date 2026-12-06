import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AdminGate, type AdminNavigation } from '../components/admin/AdminGate';
import { TextField } from '../components/preregister/Fields';
import { Card, CenteredModal, PrimaryButton, SecondaryButton } from '../components/ui';
import { useAnonymizePreregistration } from '../hooks';
import { isValidEmail } from '../lib/preregistration';
import { describeError } from '../services';
import { colors, spacing, typography } from '../theme';

/**
 * TÉCAP admin: erasure on request. The person's name, e-mail, phone and consents are wiped; the
 * anonymous count stays so the figures do not change.
 */
export function AdminPrivacyScreen({ navigation }: { navigation?: AdminNavigation }) {
  return (
    <AdminGate
      navigation={navigation}
      title='Suppression sur demande'
      subtitle='Effacer les données d’une personne qui le demande.'
    >
      <Erase />
    </AdminGate>
  );
}

function Erase() {
  const anonymize = useAnonymizePreregistration();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const ask = () => {
    setResult(null);
    if (!isValidEmail(email)) {
      setError('Saisis l’adresse e-mail exacte de la personne.');
      return;
    }
    setError(undefined);
    setConfirming(true);
  };
  const run = () => {
    setConfirming(false);
    anonymize.mutate(email, {
      onSuccess: (found) => {
        setResult(
          found
            ? {
                ok: true,
                text: 'Données effacées. La préinscription reste comptée, sans aucun nom ni contact.',
              }
            : { ok: false, text: 'Aucune préinscription avec cette adresse.' },
        );
        if (found) setEmail('');
      },
      onError: (failure) => setResult({ ok: false, text: describeError(failure).message }),
    });
  };

  return (
    <>
      <Card>
        <Text style={styles.copy}>
          À utiliser après une demande de la personne, une fois son identité vérifiée par un moyen
          indépendant du formulaire. L’action est définitive.
        </Text>
        <TextField
          label='Adresse e-mail de la personne'
          value={email}
          onChangeText={setEmail}
          keyboardType='email-address'
          autoCapitalize='none'
          error={error}
          testID='erase-email'
        />
        <PrimaryButton
          label='Effacer ses données'
          busyLabel='Effacement…'
          busy={anonymize.isPending}
          onPress={ask}
          testID='erase-ask'
        />
      </Card>
      {result ? (
        <Text
          style={result.ok ? styles.ok : styles.error}
          accessibilityRole={result.ok ? undefined : 'alert'}
          accessibilityLiveRegion='polite'
          testID='erase-result'
        >
          {result.text}
        </Text>
      ) : null}
      <CenteredModal
        visible={confirming}
        onClose={() => setConfirming(false)}
        accessibilityLabel='Confirmation'
        tone='gold'
      >
        <View style={styles.modal}>
          <Text style={styles.title}>Effacer définitivement ?</Text>
          <Text style={styles.copy}>
            Le nom, l’e-mail, le téléphone et les consentements liés à {email.trim()} seront
            supprimés. Cette action ne peut pas être annulée.
          </Text>
          <PrimaryButton label='Effacer' onPress={run} testID='erase-confirm' />
          <SecondaryButton label='Annuler' onPress={() => setConfirming(false)} />
        </View>
      </CenteredModal>
    </>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.cardTitle, color: colors.text },
  copy: { ...typography.body, color: colors.mutedStrong },
  modal: { padding: spacing.lg, gap: spacing.md },
  ok: { ...typography.bodySmall, color: colors.green },
  error: { ...typography.bodySmall, color: colors.danger },
});
