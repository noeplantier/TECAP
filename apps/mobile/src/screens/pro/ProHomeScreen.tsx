import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MyFigures } from '../../components/pro/MyFigures';
import { proStyles } from '../../components/pro/ProParts';
import { useEventInterest, useVenueEvents, useVenueOffers } from '../../hooks';
import { missingSheetParts, PLAN_INFO } from '../../lib/pro';
import type { PartnerVenue } from '../../services';
import { colors } from '../../theme';
import { HoloCard } from '../../components/venue/HoloCard';
import { holoVenue } from '../../components/venue/holoData';
import { ProGate, type ProNavigation } from './ProGate';

/** Dashboard of a partner: the venue, its plan as a label, and the three things they manage. */
export function ProHomeScreen({ navigation }: { navigation: ProNavigation }) {
  return (
    <ProGate navigation={navigation} title='Mon établissement'>
      {(venue) => <Dashboard venueId={venue.id} navigation={navigation} venue={venue} />}
    </ProGate>
  );
}

function Dashboard({
  venue,
  venueId,
  navigation,
}: {
  venue: PartnerVenue;
  venueId: string;
  navigation: ProNavigation;
}) {
  const events = useVenueEvents(venueId);
  const offers = useVenueOffers(venueId);
  const interest = useEventInterest(venueId);
  const interested = (interest.data ?? []).reduce((sum, row) => sum + row.interested, 0);
  const going = (interest.data ?? []).reduce((sum, row) => sum + row.going, 0);
  const plan = venue.plan ? PLAN_INFO[venue.plan] : null;
  const missing = missingSheetParts(venue);
  const rows = [
    {
      screen: 'ProVenue',
      title: 'Fiche établissement',
      hint: 'Logo, photos, catégorie, adresse, position, horaires, contact, aperçu',
    },
    {
      screen: 'ProEvents',
      title: 'Événements et soirées',
      hint: events.data
        ? `${events.data.length} événement${events.data.length > 1 ? 's' : ''}`
        : 'Publier et modifier',
    },
    {
      screen: 'ProOffers',
      title: 'Offres exclusives',
      hint: offers.data
        ? `${offers.data.length} offre${offers.data.length > 1 ? 's' : ''}`
        : 'Créer une offre pour les utilisateurs',
    },
  ];
  return (
    <>
      {/* The card members see: the venue's own, in gold. */}
      <HoloCard venue={holoVenue(venue)} eyebrow='TA CARTE TÉCAP' testID='pro-holo' />
      <View style={proStyles.card}>
        <Text style={proStyles.cardTitle}>{venue.name}</Text>
        <Text style={[proStyles.tag, !venue.is_published && proStyles.tagOff]}>
          {venue.is_published ? 'Visible des utilisateurs' : 'Pas encore visible'}
        </Text>
        <Text style={proStyles.muted}>
          {venue.is_published
            ? 'Ta fiche, tes événements et tes offres apparaissent dans TÉCAP.'
            : 'TÉCAP publie ton établissement après vérification. Tu peux déjà préparer ta fiche, tes événements et tes offres.'}
        </Text>
      </View>

      {missing.length ? (
        <View style={proStyles.card} testID='pro-sheet-todo'>
          <Text style={proStyles.cardTitle}>Complète ta fiche</Text>
          {missing.map((line) => (
            <Text key={line} style={proStyles.body}>
              • {line}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={proStyles.card} testID='pro-plan'>
        <Text style={proStyles.cardTitle}>Ta formule</Text>
        {plan ? (
          <>
            <Text style={proStyles.tag}>{plan.label}</Text>
            <Text style={proStyles.body}>{plan.tagline}</Text>
            {plan.features.map((feature) => (
              <Text key={feature} style={proStyles.body}>
                • {feature}
              </Text>
            ))}
          </>
        ) : (
          <Text style={proStyles.body}>
            Ta formule n’est pas encore définie. Les modalités sont fixées ensemble, selon ton
            établissement, ton calendrier et tes objectifs.
          </Text>
        )}
        <Text style={proStyles.muted}>
          Information seulement : aucun paiement ni abonnement dans l’application.
        </Text>
      </View>

      <View style={proStyles.card} testID='pro-interest'>
        <Text style={proStyles.cardTitle}>Intérêt pour tes événements</Text>
        {interest.isError ? (
          <Text style={proStyles.muted}>Compteurs indisponibles pour le moment.</Text>
        ) : interest.isLoading ? (
          <Text style={proStyles.muted}>Chargement…</Text>
        ) : (
          <>
            <Text style={proStyles.body}>
              {interested} intéressé(s) · {going} y vont
            </Text>
            <Text style={proStyles.muted}>
              Des indications, pas des présences confirmées : tu ne vois jamais qui, seulement
              combien. Détail par événement dans « Événements et soirées ».
            </Text>
          </>
        )}
      </View>

      <MyFigures venueId={venueId} />

      {rows.map((row) => (
        <Pressable
          key={row.screen}
          onPress={() => navigation.navigate(row.screen)}
          accessibilityRole='button'
          testID={`pro-row-${row.screen}`}
          style={[proStyles.card, styles.row]}
        >
          <View style={styles.rowCopy}>
            <Text style={proStyles.cardTitle}>{row.title}</Text>
            <Text style={proStyles.muted}>{row.hint}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}

      <Text style={proStyles.muted}>
        Confidentialité : tu ne vois jamais l’identité ni la position d’un utilisateur. TÉCAP PRO ne
        montre que ce que tu publies.
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 72 },
  rowCopy: { flex: 1, gap: 4 },
  chevron: { color: colors.mutedStrong, fontSize: 26 },
});
