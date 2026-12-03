import { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useEvents, useMapPois, usePartnerFeed } from '../hooks';
import { poiPhotoForCategory } from '../lib/mapData';
import { isBackendEnabled } from '../lib/runtime';
import { suggestForTonight, type Suggestion } from '../lib/suggestions';
import { colors, radius } from '../theme';
import { NeonIcon } from './NeonIcon';

/**
 * Ideas for the selected plan, taken from existing places, events and partner content. One action
 * per card: use that place in the status. Nothing is published by tapping it.
 */
export function TonightSuggestions({
  plan,
  city,
  citySlug,
  selectedVenue,
  onPickVenue,
  onSuggested,
}: {
  plan: string;
  city: string;
  citySlug: string;
  selectedVenue: string;
  onPickVenue: (venueName: string) => void;
  /** Tells the page which partner items are already shown, so they are not listed twice. */
  onSuggested?: (suggestions: Suggestion[]) => React.ReactNode;
}) {
  const { pois, poisQuery, hotspotsQuery } = useMapPois(city);
  const events = useEvents();
  const feed = usePartnerFeed(citySlug);

  const suggestions = useMemo(
    () =>
      suggestForTonight({
        plan,
        city,
        pois,
        events: events.data ?? [],
        partnerItems: [...(feed.data?.events ?? []), ...(feed.data?.offers ?? [])],
      }),
    [city, events.data, feed.data, plan, pois],
  );

  const queries = [poisQuery, hotspotsQuery, events, feed];
  const loading = isBackendEnabled && !suggestions.length && queries.some((q) => q.isLoading);
  const failed = isBackendEnabled && !suggestions.length && queries.some((q) => q.isError);
  const retry = () => queries.forEach((query) => void query.refetch());

  return (
    <View style={styles.section} testID='tonight-suggestions'>
      <Text style={styles.title} accessibilityRole='header'>
        Idées pour ton plan
      </Text>
      {loading ? (
        <Text style={styles.note}>Recherche d’idées…</Text>
      ) : failed ? (
        <View style={styles.box}>
          <Text style={styles.note}>Les idées ne peuvent pas être chargées pour le moment.</Text>
          <Pressable onPress={retry} accessibilityRole='button' style={styles.retry}>
            <Text style={styles.retryText}>Réessayer</Text>
          </Pressable>
        </View>
      ) : suggestions.length === 0 ? (
        <View style={styles.box} testID='suggestions-empty'>
          <Text style={styles.note}>
            Rien ne correspond à ton plan « {plan} » à {city} pour l’instant. Change de plan ou
            saisis un lieu.
          </Text>
        </View>
      ) : (
        suggestions.map((item) => {
          const chosen = selectedVenue.trim().toLowerCase() === item.venueName.toLowerCase();
          // Stock photos only illustrate demo places: on a real server they would pass for the
          // actual venue.
          const photo =
            item.photoUrl ??
            (!isBackendEnabled && item.category ? poiPhotoForCategory(item.category) : undefined);
          return (
            <View key={item.key} style={styles.card} testID={`suggestion-${item.key}`}>
              <View style={styles.row}>
                {photo ? (
                  <Image source={{ uri: photo }} style={styles.photo} resizeMode='cover' />
                ) : (
                  <View style={[styles.photo, styles.noPhoto]}>
                    <NeonIcon
                      name={item.kind === 'offer' ? 'gift-outline' : 'location-outline'}
                      size={26}
                      tone='pink'
                    />
                  </View>
                )}
                <View style={styles.copy}>
                  {item.label ? (
                    <Text style={[styles.label, item.label === 'Sponsorisé' && styles.sponsored]}>
                      {item.label}
                    </Text>
                  ) : null}
                  <Text style={styles.name} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.meta} numberOfLines={2}>
                    {item.detail}
                  </Text>
                  <Text style={styles.reason}>
                    {item.reason}
                    {/* Many place subtitles already give the count: never say it twice. */}
                    {item.people > 0 && !item.detail.includes(String(item.people))
                      ? ` · ${item.people} plan${item.people > 1 ? 's' : ''} partagé${item.people > 1 ? 's' : ''}`
                      : ''}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => onPickVenue(item.venueName)}
                disabled={chosen}
                accessibilityRole='button'
                accessibilityState={{ selected: chosen, disabled: chosen }}
                accessibilityLabel={
                  chosen ? `${item.venueName}, lieu choisi` : `Choisir ${item.venueName}`
                }
                testID={`pick-${item.key}`}
                style={[styles.cta, chosen && styles.ctaChosen]}
              >
                <Text style={styles.ctaText}>{chosen ? 'Lieu choisi ✓' : 'Choisir ce lieu'}</Text>
              </Pressable>
            </View>
          );
        })
      )}
      {onSuggested?.(suggestions)}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  box: {
    gap: 8,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  note: { color: colors.mutedStrong, fontSize: 14, lineHeight: 20 },
  retry: { minHeight: 44, justifyContent: 'center' },
  retryText: { color: colors.pinkLight, fontSize: 15, fontWeight: '800' },
  card: {
    gap: 10,
    padding: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', gap: 12 },
  photo: { width: 84, height: 84, borderRadius: radius.md },
  noPhoto: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
  },
  copy: { flex: 1, gap: 2 },
  label: {
    color: colors.mutedStrong,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  sponsored: { color: colors.goldLight },
  name: { color: colors.text, fontSize: 16, fontWeight: '900' },
  meta: { color: colors.mutedStrong, fontSize: 13, lineHeight: 18 },
  reason: { color: colors.goldLight, fontSize: 12, lineHeight: 17, fontWeight: '700' },
  cta: {
    minHeight: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaChosen: { backgroundColor: colors.pinkWash, borderWidth: 1, borderColor: colors.pink },
  ctaText: { color: colors.text, fontSize: 15, fontWeight: '900' },
});
