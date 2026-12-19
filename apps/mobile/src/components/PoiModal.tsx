import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { categoryLabels, poiPhotoForCategory, type TecapPoi } from '../lib/mapData';
import { goToDiscover, goToOutings, type NavigationProp } from '../navigation/routes';
import { colors, radius } from '../theme';
import { PrimaryButton } from './ui/Button';
import { CenteredModal } from './ui/CenteredModal';

export function poiActionLabel(poi: TecapPoi): string {
  if (poi.action === 'event') return 'Voir l’événement';
  if (poi.action === 'invite') return 'Proposer de se capter';
  // A partner venue has a sheet of its own: say that is where the button goes.
  return poi.venueId ? 'Voir la fiche' : 'Voir qui sort';
}

/** Opens what the card's main action points to, from any tab. */
export function openPoi(navigation: NavigationProp, poi: TecapPoi) {
  if (poi.action === 'event') goToOutings(navigation, 'Night');
  else if (poi.action === 'invite') goToDiscover(navigation, 'Invitation');
  else
    goToOutings(navigation, 'VenueDetail', {
      venue: poi.name,
      venueId: poi.venueId,
      count: poi.participantCount,
      kind: categoryLabels[poi.category],
    });
}

/**
 * The information card of one point of interest, centred over the blurred map. The caller passes
 * the tapped marker, so it always shows that marker's own data.
 */
export function PoiModal({
  poi,
  onClose,
  onAction,
}: {
  poi: TecapPoi | null;
  onClose: () => void;
  onAction: (poi: TecapPoi) => void;
}) {
  const gold = poi?.accent === 'gold';
  return (
    <CenteredModal
      visible={poi !== null}
      onClose={onClose}
      accessibilityLabel={poi ? `Fiche de ${poi.name}` : 'Fiche du lieu'}
      tone={gold ? 'gold' : 'pink'}
      testID='poi-modal'
    >
      {poi ? (
        <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          <View style={[styles.photoWrap, !poi.photoUrl && poi.venueId ? styles.noPhoto : null]}>
            {/* A partner venue without a photo stays neutral rather than borrow a stock one. */}
            {poi.photoUrl || !poi.venueId ? (
              <Image
                source={{ uri: poi.photoUrl ?? poiPhotoForCategory(poi.category) }}
                style={styles.photo}
                resizeMode='cover'
                accessibilityLabel={`Photo de ${poi.name}`}
              />
            ) : null}
            <View style={styles.photoShade} />
            <View style={styles.photoTop}>
              <Text style={styles.pill}>{categoryLabels[poi.category]}</Text>
              <Pressable
                onPress={onClose}
                style={styles.close}
                accessibilityRole='button'
                accessibilityLabel='Fermer la fiche'
                testID='poi-modal-close'
              >
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.body}>
            <Text style={styles.title} accessibilityRole='header' testID='poi-modal-title'>
              {poi.name}
            </Text>
            {poi.subtitle ? <Text style={styles.venue}>{poi.subtitle}</Text> : null}
            <View style={styles.facts}>
              <Fact label='Lieu' value={poi.city} />
              {poi.startsAt ? (
                <Fact
                  label={poi.venueId ? 'Prochaine soirée' : 'Date et heure'}
                  value={poi.startsAt}
                />
              ) : null}
              {poi.participantCount > 0 ? (
                <Fact
                  label='Présents'
                  value={`${poi.participantCount} ${poi.participantCount > 1 ? 'personnes' : 'personne'} ce soir`}
                />
              ) : null}
            </View>
            {poi.description ? <Text style={styles.description}>{poi.description}</Text> : null}
            {poi.category === 'hotspot' ? (
              <Text style={styles.privacy}>
                Zone agrégée : aucune position individuelle n’est affichée.
              </Text>
            ) : null}
            <PrimaryButton
              tone={gold ? 'gold' : 'pink'}
              label={poiActionLabel(poi)}
              onPress={() => onAction(poi)}
              style={styles.cta}
              testID='poi-modal-action'
            />
          </View>
        </ScrollView>
      ) : null}
    </CenteredModal>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photoWrap: { height: 150, backgroundColor: colors.surfaceStrong },
  noPhoto: { height: 'auto' },
  photo: { ...StyleSheet.absoluteFillObject },
  photoShade: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.scrim },
  photoTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
  },
  pill: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
    backgroundColor: colors.scrimStrong,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.scrimStrong,
  },
  closeText: { color: colors.text, fontSize: 26, lineHeight: 28 },
  body: { padding: 20, gap: 4 },
  title: { color: colors.text, fontSize: 22, lineHeight: 27, fontWeight: '900' },
  venue: { color: colors.mutedStrong, fontSize: 14, lineHeight: 20 },
  facts: {
    marginTop: 14,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
  },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  factLabel: { color: colors.muted, fontSize: 13 },
  factValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  description: { color: colors.mutedStrong, fontSize: 14, lineHeight: 21, marginTop: 14 },
  privacy: { color: colors.goldLight, fontSize: 12, lineHeight: 17, marginTop: 10 },
  cta: { marginTop: 18 },
});
