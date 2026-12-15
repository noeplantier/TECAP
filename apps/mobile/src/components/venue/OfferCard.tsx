import { StyleSheet, Text } from 'react-native';
import { offerKindLabel } from '../../lib/pro';
import type { PublicOffer } from '../../services';
import { colors, typography } from '../../theme';
import { Badge, Card } from '../ui';

/** A simple offer: its type, what it is, until when, and the event it belongs to if any. */
export function OfferCard({ offer, eventName }: { offer: PublicOffer; eventName?: string | null }) {
  const until = new Date(offer.valid_until).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
  });
  return (
    <Card tone='gold' testID={`offer-card-${offer.id}`}>
      <Badge label={offerKindLabel(offer.kind)} tone='gold' />
      <Text style={styles.title} accessibilityRole='header'>
        {offer.title}
      </Text>
      {offer.description ? <Text style={styles.body}>{offer.description}</Text> : null}
      {eventName ? <Text style={styles.meta}>Pour : {eventName}</Text> : null}
      <Text style={styles.meta}>Valable jusqu’au {until}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.text },
  body: { ...typography.body, color: colors.mutedStrong },
  meta: { ...typography.caption, color: colors.muted },
});
