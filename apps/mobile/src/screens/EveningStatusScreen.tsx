import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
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

      <Text style={styles.question}>
        {hasStatus ? 'Modifier mon plan' : 'Choisis ton plan du soir'}
      </Text>
      <View style={styles.options} accessibilityRole='radiogroup'>
        {OUTING_OPTIONS.map((option) => (
          <Pressable
            key={option}
            onPress={() => setSelected(option)}
            accessibilityRole='radio'
            accessibilityState={{ selected: selected === option }}
            style={[styles.option, selected === option && styles.optionActive]}
          >
            <Text style={[styles.optionText, selected === option && styles.optionTextActive]}>
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.venuePicker}>
        <Text style={styles.venueLabel}>Lieu facultatif · partagé uniquement si tu le choisis</Text>
        <TextInput
          value={venue}
          onChangeText={setVenue}
          placeholder='Où es-tu ? (facultatif)'
          placeholderTextColor={colors.muted}
          style={styles.venueInput}
          maxLength={120}
          accessibilityLabel='Où es-tu ? lieu facultatif'
        />
        {venueSuggestions.length > 0 && (
          <View style={styles.suggestions}>
            {venueSuggestions
              .filter((item) => !venue || item.toLowerCase().includes(venue.toLowerCase()))
              .map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setVenue(item)}
                  accessibilityRole='button'
                  style={[styles.suggestion, venue === item && styles.suggestionActive]}
                >
                  <Text
                    style={[styles.suggestionText, venue === item && styles.suggestionTextActive]}
                  >
                    ⌖ {item}
                  </Text>
                </Pressable>
              ))}
          </View>
        )}
        {venue ? (
          <Pressable
            onPress={() => setVenue('')}
            accessibilityRole='button'
            style={styles.clearVenue}
          >
            <Text style={styles.clearVenueText}>Ne pas partager de lieu</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.durationTitle}>Visible pendant</Text>
      <View style={styles.durations} accessibilityRole='radiogroup'>
        {STATUS_DURATIONS.map((minutes) => (
          <Pressable
            key={minutes}
            onPress={() => setDuration(minutes)}
            accessibilityRole='radio'
            accessibilityState={{ selected: duration === minutes }}
            style={[styles.durationChip, duration === minutes && styles.durationChipActive]}
          >
            <Text style={[styles.durationText, duration === minutes && styles.durationTextActive]}>
              {durationLabel(minutes)}
            </Text>
          </Pressable>
        ))}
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
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 11 },
  option: {
    minHeight: 44,
    justifyContent: 'center',
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
  },
  optionActive: { borderColor: colors.pink, backgroundColor: colors.pinkWash },
  optionText: { color: colors.mutedStrong, fontSize: 14 },
  optionTextActive: { color: colors.text, fontWeight: '800' },
  venuePicker: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 13,
    marginTop: 16,
  },
  venueLabel: { color: colors.mutedStrong, fontSize: 12 },
  venueInput: { color: colors.text, fontSize: 16, minHeight: 44, marginTop: 2 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  suggestion: {
    minHeight: 40,
    justifyContent: 'center',
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
  },
  suggestionActive: { borderColor: colors.pink, backgroundColor: colors.pinkWash },
  suggestionText: { color: colors.mutedStrong, fontSize: 13 },
  suggestionTextActive: { color: colors.pinkLight, fontWeight: '700' },
  clearVenue: { minHeight: 44, justifyContent: 'center' },
  clearVenueText: { color: colors.mutedStrong, fontSize: 13, textDecorationLine: 'underline' },
  durationTitle: { color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 16 },
  durations: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  durationChip: {
    minHeight: 44,
    minWidth: 62,
    justifyContent: 'center',
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.pill,
    alignItems: 'center',
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
  },
  durationChipActive: { borderColor: colors.pink, backgroundColor: colors.pinkWash },
  durationText: { color: colors.mutedStrong, fontSize: 14, fontWeight: '700' },
  durationTextActive: { color: colors.pinkLight, fontWeight: '900' },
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
