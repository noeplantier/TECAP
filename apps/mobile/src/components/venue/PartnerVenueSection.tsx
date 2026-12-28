import { StyleSheet, Text, View } from 'react-native';
import { categoryLabel } from '../../lib/pro';
import { venuePhotoUrl, type PublicVenue, type VenueSheetContent } from '../../services';
import { colors, spacing, typography } from '../../theme';
import { AgendaEventCard } from './AgendaEventCard';
import { OfferCard } from './OfferCard';
import { VenueSheet, type VenueSheetData } from './VenueSheet';

/** The public fields of a partner venue, shaped for the sheet. */
export function sheetDataFor(venue: PublicVenue): VenueSheetData {
  return {
    name: venue.name,
    categoryLabel: categoryLabel(venue.category),
    address: venue.address,
    description: venue.description,
    hours: venue.hours,
    vibe: venue.vibe,
    practicalInfo: venue.practical_info,
    phone: venue.phone,
    website: venue.website,
    logoUrl: venue.logo_path ? venuePhotoUrl(venue.logo_path) : null,
    photoUrls: venue.photo_paths.map(venuePhotoUrl),
    position:
      venue.latitude !== null && venue.longitude !== null
        ? { latitude: Number(venue.latitude), longitude: Number(venue.longitude) }
        : null,
  };
}

/** A partner venue as users see it: its sheet, its upcoming events and its offers. */
export function PartnerVenueSection({ sheet }: { sheet: VenueSheetContent }) {
  const eventNames = new Map(sheet.events.map((event) => [event.id, event.name]));
  return (
    <View style={styles.wrap} testID='partner-venue-section'>
      {/* The golden card above already says the category and the ambiance. */}
      <VenueSheet
        venue={{ ...sheetDataFor(sheet.venue), categoryLabel: null, vibe: '' }}
        showCover={false}
        showName={false}
      />
      <Text style={styles.section} accessibilityRole='header'>
        Prochains événements
      </Text>
      {sheet.events.length ? (
        sheet.events.map((event) => (
          <AgendaEventCard key={event.id} event={event} showVenue={false} />
        ))
      ) : (
        <Text style={styles.empty} testID='partner-no-events'>
          Aucun événement annoncé pour l’instant.
        </Text>
      )}
      {sheet.offers.length ? (
        <>
          <Text style={styles.section} accessibilityRole='header'>
            Offres
          </Text>
          {sheet.offers.map((offer) => (
            <OfferCard
              key={offer.id}
              offer={offer}
              eventName={offer.event_id ? eventNames.get(offer.event_id) : null}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  section: { ...typography.title, color: colors.text },
  empty: { ...typography.body, color: colors.mutedStrong },
});
