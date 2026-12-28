import { ScrollView, StyleSheet, Text } from 'react-native';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  ScreenHeader,
  SecondaryButton,
  Tappable,
} from '../components/ui';
import { useMyPasses } from '../hooks';
import { formatEventWhen } from '../lib/pro';
import { isBackendEnabled } from '../lib/runtime';
import { goToOutings } from '../navigation/routes';
import { colors, spacing, typography } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };

const STATE_LABELS = { generated: 'Valide', used: 'Utilisé', invalid: 'Non valide' } as const;

/**
 * Only the person's real passes. No stand-in code and no sample name: without a pass the screen
 * says there is none.
 */
export function PassScreen({ navigation }: { navigation: Navigation }) {
  const passes = useMyPasses();
  const back = () => goToOutings(navigation, 'Night');

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ScreenHeader kicker='PASS NIGHT' title='Mes pass' onBack={back} />
      {isBackendEnabled && passes.isLoading ? (
        <LoadingSkeleton rows={2} label='Chargement de tes pass' />
      ) : isBackendEnabled && passes.isError ? (
        <ErrorState
          error={passes.error}
          title='Pass indisponibles'
          onRetry={() => void passes.refetch()}
        />
      ) : passes.data?.length ? (
        passes.data.map((pass) => (
          <Tappable
            key={pass.id}
            onPress={() => goToOutings(navigation, 'VenueDetail', { venue: pass.venue })}
            accessibilityLabel={`${pass.eventName}, voir ${pass.venue}`}
          >
            <Card tone='gold' highlighted={pass.state === 'generated'} testID={`pass-${pass.id}`}>
              <Badge
                label={STATE_LABELS[pass.state]}
                tone={pass.state === 'generated' ? 'gold' : 'neutral'}
              />
              <Text style={styles.name}>{pass.eventName}</Text>
              <Text style={styles.meta}>
                {formatEventWhen(pass.startsAt)} · {pass.venue} · {pass.city} ›
              </Text>
            </Card>
          </Tappable>
        ))
      ) : (
        <EmptyState
          icon='▦'
          title='Aucun pass'
          body='La billetterie TÉCAP Night n’est pas encore ouverte : rien à présenter pour l’instant.'
        />
      )}
      <SecondaryButton label='Voir les soirées' onPress={back} />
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
  name: { ...typography.cardTitle, color: colors.text },
  meta: { ...typography.bodySmall, color: colors.mutedStrong },
});
