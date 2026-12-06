import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { Card, ErrorState, PrimaryButton, SecondaryButton } from '../components/ui';
import { useConfirmPreregistration } from '../hooks';
import { isBackendEnabled } from '../lib/runtime';
import { colors, spacing, typography } from '../theme';

type Props = {
  navigation?: { navigate?: (screen: string) => void };
  route?: { params?: { token?: string } };
};

/**
 * Where the link of the confirmation e-mail lands (`/confirm/:token`). The address is confirmed
 * by a press, not by opening the page: mail programs that preview links would otherwise use up
 * the single-use token before the person sees it.
 */
export function ConfirmEmailScreen({ navigation, route }: Props) {
  const token = (route?.params?.token ?? '').trim();
  const confirm = useConfirmPreregistration();
  const outcome = confirm.data;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.column}>
        <View style={styles.top}>
          <BrandLogo size='medium' />
          <Text style={styles.kicker}>CONFIRMATION</Text>
        </View>
        {!isBackendEnabled ? (
          <Card testID='demo-notice'>
            <Text style={styles.title}>Aperçu démo</Text>
            <Text style={styles.copy}>
              Rien n’est confirmé : le serveur TÉCAP n’est pas activé.
            </Text>
          </Card>
        ) : null}
        {outcome === 'confirmed' ? (
          <Card tone='pink' highlighted testID='confirm-done'>
            <Text style={styles.title}>{isBackendEnabled ? 'Adresse confirmée' : 'Aperçu'}</Text>
            <Text style={styles.copy}>
              {isBackendEnabled
                ? 'Ta préinscription compte maintenant. On te prévient dès que TÉCAP ouvre dans ta ville.'
                : 'Rien n’a été confirmé. Dans la vraie version, ta préinscription compterait maintenant.'}
            </Text>
          </Card>
        ) : outcome === 'expired' ? (
          <Card tone='gold' testID='confirm-expired'>
            <Text style={styles.title}>Ce lien a expiré</Text>
            <Text style={styles.copy}>
              Il n’est valable que quelques jours. Ta préinscription est toujours enregistrée.
            </Text>
          </Card>
        ) : outcome === 'invalid' || token === '' ? (
          <Card tone='gold' testID='confirm-invalid'>
            <Text style={styles.title}>Ce lien n’est plus valable</Text>
            <Text style={styles.copy}>
              Il a déjà servi, ou il est incomplet. Si tu as déjà confirmé ton adresse, tout est en
              ordre.
            </Text>
          </Card>
        ) : (
          <Card>
            <Text style={styles.title}>Confirme ton adresse email</Text>
            <Text style={styles.copy}>
              Une touche suffit pour valider ta préinscription à TÉCAP.
            </Text>
            {confirm.isError ? (
              <ErrorState error={confirm.error} title='Confirmation impossible' />
            ) : null}
            <PrimaryButton
              label='Confirmer mon adresse'
              busyLabel='Confirmation…'
              busy={confirm.isPending}
              onPress={() => confirm.mutate(token)}
              testID='confirm-button'
            />
          </Card>
        )}
        <SecondaryButton label='Aller à TÉCAP' onPress={() => navigation?.navigate?.('Auth')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, backgroundColor: colors.canvas, padding: spacing.lg, paddingBottom: 48 },
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.md },
  top: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.md },
  kicker: { ...typography.eyebrow, color: colors.gold },
  title: { ...typography.title, color: colors.text },
  copy: { ...typography.body, color: colors.mutedStrong },
});
