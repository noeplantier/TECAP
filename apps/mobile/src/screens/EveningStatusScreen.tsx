import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { PartnerFeed } from '../components/PartnerFeed';
import { TonightSuggestions } from '../components/TonightSuggestions';
import { Dropdown } from '../components/ui';
import { ErrorState } from '../components/StateViews';
import {
  useLaunchAreas,
  useOwnStatus,
  usePointsOfInterest,
  usePublishStatus,
  useRemoveStatus,
} from '../hooks';
import {
  clockTime,
  durationLabel,
  OUTING_OPTIONS,
  STATUS_DURATIONS,
  statusTypeLabel,
} from '../lib/outings';
import { isBackendEnabled } from '../lib/runtime';
import { DEFAULT_ZONE } from '../lib/zones';
import { goToDiscover } from '../navigation/routes';
import { describeError } from '../services';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type StatusRoute = { params?: { venue?: string } };

const demoVenueSuggestionsByCity: Record<string, string[]> = {
  'Saint-Brieuc': ['Place du Chai', 'Port du Légué', 'La Passerelle', 'Les Rosaires'],
  Guingamp: ['Place du Centre', 'Champ-au-Roy', 'Vallée du Trieux'],
};

function toCitySlug(name: string) {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || DEFAULT_ZONE.slug
  );
}

type Feedback = { kind: 'success' | 'error'; text: string };

/**
 * "T'as quoi de prévu ce soir ?" — a voluntary, temporary status. The place is shared only if
 * the person chooses one; the status disappears by itself (12 hours at most) and can be changed
 * or removed at any time. Results are shown on the page, never as a pop-up that web ignores.
 */
export function EveningStatusScreen({
  navigation,
  route,
}: {
  navigation: Navigation;
  route?: StatusRoute;
}) {
  const city = useAppStore((state) => state.city);
  const outingStatus = useAppStore((state) => state.outingStatus);
  const publishOutingStatus = useAppStore((state) => state.publishOutingStatus);
  const removeOutingStatus = useAppStore((state) => state.removeOutingStatus);
  const publishRemote = usePublishStatus();
  const removeRemote = useRemoveStatus();
  const remoteStatus = useOwnStatus();
  const launchAreasQuery = useLaunchAreas();
  const activeArea =
    launchAreasQuery.data?.find((area) => area.name === city) ?? launchAreasQuery.data?.[0];
  const citySlug = activeArea?.slug ?? toCitySlug(city);
  const poisQuery = usePointsOfInterest(citySlug);
  const [selected, setSelected] = useState<string>(outingStatus?.activityType ?? OUTING_OPTIONS[0]);
  const [venue, setVenue] = useState(outingStatus?.venue ?? route?.params?.venue ?? '');
  const [duration, setDuration] = useState<number>(120);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const venueSuggestions = useMemo(() => {
    if (isBackendEnabled) return (poisQuery.data ?? []).map((poi) => poi.name).slice(0, 6);
    return demoVenueSuggestionsByCity[city] ?? demoVenueSuggestionsByCity['Saint-Brieuc'] ?? [];
  }, [city, poisQuery.data]);

  const planOptions = useMemo(() => OUTING_OPTIONS.map((o) => ({ value: o, label: o })), []);
  const durationOptions = useMemo(
    () => STATUS_DURATIONS.map((m) => ({ value: String(m), label: durationLabel(m) })),
    [],
  );
  const venueOptions = useMemo(
    () => [
      { value: '', label: 'Ne pas partager de lieu' },
      ...venueSuggestions.map((name) => ({ value: name, label: name })),
    ],
    [venueSuggestions],
  );

  useEffect(() => {
    if (!isBackendEnabled && outingStatus && outingStatus.expiresAt <= Date.now())
      removeOutingStatus();
  }, [outingStatus, removeOutingStatus]);

  useEffect(() => {
    if (!remoteStatus.data) return;
    if (!route?.params?.venue) setVenue(remoteStatus.data.venue ?? '');
    setSelected(statusTypeLabel(remoteStatus.data.status_type));
  }, [remoteStatus.data, route?.params?.venue]);

  const currentExpiry = isBackendEnabled
    ? remoteStatus.data
      ? Date.parse(remoteStatus.data.expires_at)
      : null
    : (outingStatus?.expiresAt ?? null);
  const hasStatus = currentExpiry !== null && currentExpiry > Date.now();
  const currentLabel = isBackendEnabled
    ? remoteStatus.data
      ? statusTypeLabel(remoteStatus.data.status_type)
      : null
    : (outingStatus?.activityType ?? null);
  const currentVenue = isBackendEnabled ? remoteStatus.data?.venue : outingStatus?.venue;
  const newExpiry = Date.now() + duration * 60_000;

  const publish = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const cleanVenue = venue.trim() || undefined;
      if (isBackendEnabled) {
        await publishRemote.mutateAsync({
          activityType: selected,
          city,
          venue: cleanVenue,
          durationMinutes: duration,
        });
      } else {
        publishOutingStatus({
          activityType: selected,
          city,
          venue: cleanVenue,
          timeWindow: 'Ce soir',
          expiresAt: newExpiry,
        });
      }
      setFeedback({
        kind: 'success',
        text: `${hasStatus ? 'Statut mis à jour' : 'Statut publié'} · visible jusqu’à ${clockTime(newExpiry)}.`,
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        text: `${describeError(error).message} Ton statut n’a pas été enregistré.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (isBackendEnabled) await removeRemote.mutateAsync();
      else removeOutingStatus();
      setFeedback({ kind: 'success', text: 'Statut retiré · il n’est plus visible.' });
    } catch (error) {
      setFeedback({
        kind: 'error',
        text: `${describeError(error).message} Ton statut est toujours visible.`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps='handled'>
      <View style={styles.header}>
        <Pressable
          onPress={() =>
            navigation.goBack ? navigation.goBack() : goToDiscover(navigation, 'Home')
          }
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.iconButton}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <View style={styles.brandHeader}>
          <BrandLogo size='small' />
          <Text style={styles.context}>MON SOIR · {city.toUpperCase()}</Text>
        </View>
        <View style={styles.iconButton} />
      </View>
      <Text style={styles.heroTitle}>T’as quoi de prévu ce soir ?</Text>
      <Text style={styles.meta}>Partage une intention, sans GPS automatique.</Text>

      {isBackendEnabled && remoteStatus.isError ? (
        <ErrorState
          error={remoteStatus.error}
          title='Statut actuel indisponible'
          onRetry={() => void remoteStatus.refetch()}
        />
      ) : null}

      {hasStatus ? (
        <View style={styles.current} testID='current-status'>
          <Text style={styles.currentTitle}>● Ton statut est visible</Text>
          <Text style={styles.currentBody}>
            {currentLabel}
            {currentVenue ? ` · ${currentVenue}` : ' · sans lieu'} · jusqu’à{' '}
            {clockTime(currentExpiry!)}
          </Text>
        </View>
      ) : null}

      <Text style={styles.question}>{hasStatus ? 'Modifier mon plan' : 'Ton plan du soir'}</Text>
      <View style={styles.form}>
        <Dropdown
          label='Ton plan'
          value={selected}
          options={planOptions}
          onChange={setSelected}
          testID='status-plan'
        />
        <Dropdown
          label='Lieu (facultatif)'
          value={venue}
          options={venueOptions}
          onChange={setVenue}
          placeholder='Aucun lieu partagé'
          helper='Partagé uniquement si tu le choisis.'
          custom={{ label: 'Autre lieu', placeholder: 'Autre lieu…', maxLength: 120 }}
          testID='status-venue'
        />
        <Dropdown
          label='Visible pendant'
          value={String(duration)}
          options={durationOptions}
          onChange={(value) => setDuration(Number(value))}
          testID='status-duration'
        />
      </View>
      <View style={styles.partners}>
        <TonightSuggestions
          plan={selected}
          city={city}
          citySlug={citySlug}
          selectedVenue={venue}
          onPickVenue={setVenue}
          onSuggested={(suggestions) => (
            <PartnerFeed
              citySlug={citySlug}
              navigation={navigation}
              title='Aussi chez nos partenaires'
              excludeKeys={
                new Set(
                  suggestions
                    .filter((item) => item.key.startsWith('partner-'))
                    .map((item) => item.key.slice('partner-'.length)),
                )
              }
            />
          )}
        />
      </View>
      <View style={styles.info}>
        <Text style={styles.infoRow}>
          ◷ <Text style={styles.infoStrong}>Disparaît à {clockTime(newExpiry)}</Text>
          {`\n`}Ton statut s’efface tout seul, au plus tard après 12 heures.
        </Text>
        <Text style={styles.infoRow}>
          ♧ <Text style={styles.infoStrong}>Tu gardes le contrôle</Text>
          {`\n`}Tu peux modifier ou retirer ton statut à tout moment.
        </Text>
      </View>

      {feedback ? (
        <Text
          style={[styles.feedback, feedback.kind === 'error' && styles.feedbackError]}
          accessibilityRole={feedback.kind === 'error' ? 'alert' : undefined}
          accessibilityLiveRegion='polite'
          testID='status-feedback'
        >
          {feedback.text}
        </Text>
      ) : null}

      <Pressable
        disabled={busy}
        onPress={() => void publish()}
        accessibilityRole='button'
        style={[styles.primary, busy && styles.buttonDisabled]}
      >
        <Text style={styles.primaryText}>
          {busy ? 'Enregistrement…' : hasStatus ? 'Mettre à jour mon statut' : 'Publier mon statut'}
        </Text>
      </Pressable>
      {hasStatus && (
        <Pressable
          disabled={busy}
          onPress={() => void remove()}
          accessibilityRole='button'
          style={[styles.secondary, busy && styles.buttonDisabled]}
        >
          <Text style={styles.secondaryText}>Retirer mon statut</Text>
        </Pressable>
      )}
      <Text style={styles.note}>
        {hasStatus
          ? 'Ton statut est visible dans Qui sort ce soir.'
          : 'Rien ne sera publié sans ta validation.'}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: 28,
    paddingBottom: 112,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { color: colors.text, fontSize: 32 },
  brandHeader: { alignItems: 'center', gap: 2 },
  context: { color: colors.pinkLight, fontSize: 11, letterSpacing: 0.8, fontWeight: '700' },
  heroTitle: { color: colors.text, fontSize: 26, lineHeight: 32, fontWeight: '900', marginTop: 3 },
  meta: { color: colors.mutedStrong, fontSize: 14, marginTop: 5 },
  current: {
    backgroundColor: colors.pinkWash,
    borderColor: colors.pinkSoft,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 13,
    marginTop: 14,
  },
  currentTitle: { color: colors.pinkLight, fontSize: 14, fontWeight: '800' },
  currentBody: { color: colors.text, fontSize: 14, marginTop: 4 },
  question: { color: colors.text, fontSize: 18, fontWeight: '900', marginTop: 20 },
  form: { gap: 14, marginTop: 12 },
  partners: { marginTop: 18 },
  info: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 15,
    gap: 14,
    marginTop: 14,
  },
  infoRow: { color: colors.mutedStrong, fontSize: 14, lineHeight: 21 },
  infoStrong: { color: colors.text, fontWeight: '700' },
  feedback: {
    color: colors.green,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 14,
  },
  feedbackError: { color: colors.danger },
  primary: {
    minHeight: 52,
    backgroundColor: colors.pink,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  primaryText: { color: colors.text, fontWeight: '900', fontSize: 16 },
  secondary: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderColor: colors.lineBright,
    borderWidth: 1,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  secondaryText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  buttonDisabled: { opacity: 0.55 },
  note: { color: colors.muted, textAlign: 'center', fontSize: 12, lineHeight: 17, marginTop: 18 },
});
