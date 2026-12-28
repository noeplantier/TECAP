import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  Tappable,
} from '../components/ui';
import { useEvents } from '../hooks';
import { demoPhotos } from '../lib/demo';
import { formatEventWhen } from '../lib/pro';
import { isBackendEnabled } from '../lib/runtime';
import { goToHome, goToOutings } from '../navigation/routes';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing, typography } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };

/** TÉCAP Night: the announced dates, or the honest fact that there is none yet. */
export function NightScreen({ navigation }: { navigation: Navigation }) {
  const city = useAppStore((state) => state.city);
  const events = useEvents();
  // Partner events live in the partner feed; these are TÉCAP's own nights, not yet over.
  const nights = (events.data ?? []).filter(
    (event) => !event.venue_id && new Date(event.ends_at).getTime() > Date.now(),
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ScreenHeader
        kicker={`TÉCAP NIGHT · ${city.toLocaleUpperCase('fr-FR')} · 18+`}
        title='On se capte IRL.'
        onBack={() => goToHome(navigation)}
      />
      <Image source={{ uri: demoPhotos.night }} style={styles.hero} accessible={false} />

      {isBackendEnabled && events.isLoading ? (
        <LoadingSkeleton rows={2} label='Chargement des soirées' />
      ) : isBackendEnabled && events.isError && !nights.length ? (
        <ErrorState
          error={events.error}
          title='Soirées indisponibles'
          onRetry={() => void events.refetch()}
        />
      ) : nights.length ? (
        nights.map((night) => (
          <Tappable
            key={night.id}
            onPress={() =>
              goToOutings(navigation, 'VenueDetail', {
                venue: night.venue,
                venueId: night.venue_id ?? undefined,
              })
            }
            accessibilityLabel={`${night.name}, voir ${night.venue}`}
          >
            <Card tone='gold' testID={`night-${night.id}`}>
              <Badge label='TÉCAP NIGHT' tone='gold' />
              <Text style={styles.name}>{night.name}</Text>
              <Text style={styles.meta}>
                {formatEventWhen(night.starts_at)} · {night.venue} · {night.city} ›
              </Text>
            </Card>
          </Tappable>
        ))
      ) : (
        <EmptyState
          icon='✦'
          title='Aucune date annoncée'
          body='La prochaine TÉCAP Night apparaîtra ici avec sa date et son lieu.'
        />
      )}

      <Card>
        <Text style={styles.meta}>
          Le bracelet porté sur place est facultatif. C’est un signal social, jamais un
          consentement.
        </Text>
      </Card>

      <View style={styles.actions}>
        <PrimaryButton
          label='Publier mon plan ce soir'
          onPress={() => goToOutings(navigation, 'EveningStatus')}
        />
        <SecondaryButton
          tone='gold'
          label='Mes pass'
          onPress={() => goToOutings(navigation, 'Pass')}
        />
      </View>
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
  hero: { width: '100%', height: 180, borderRadius: radius.lg },
  name: { ...typography.cardTitle, color: colors.text },
  meta: { ...typography.bodySmall, color: colors.mutedStrong },
  actions: { gap: spacing.sm },
});
