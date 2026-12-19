import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AgendaEvent } from '../../lib/agenda';
import { categoryLabel, formatEventWhen } from '../../lib/pro';
import { colors, spacing, typography } from '../../theme';
import { Badge, Card } from '../ui';
import { EventInterestButtons } from './EventInterestButtons';

/** One event with its venue, its practical info and the two interest buttons. */
export function AgendaEventCard({
  event,
  showVenue = true,
  onOpenVenue,
}: {
  event: AgendaEvent;
  showVenue?: boolean;
  onOpenVenue?: (event: AgendaEvent) => void;
}) {
  const label = categoryLabel(event.category);
  return (
    <Card tone='pink' testID={`agenda-event-${event.id}`}>
      <Text style={styles.when}>{formatEventWhen(event.startsAt)}</Text>
      <Text style={styles.name} accessibilityRole='header'>
        {event.name}
      </Text>
      {showVenue ? (
        <View style={styles.venueRow}>
          {onOpenVenue ? (
            <Pressable
              onPress={() => onOpenVenue(event)}
              accessibilityRole='link'
              accessibilityLabel={`Voir la fiche de ${event.venueName}`}
              style={styles.venueLink}
              testID={`agenda-venue-${event.id}`}
            >
              <Text style={styles.venue}>{event.venueName}</Text>
            </Pressable>
          ) : (
            <Text style={styles.venue}>{event.venueName}</Text>
          )}
          {label ? (
            <View>
              <Badge label={label} tone='gold' />
            </View>
          ) : null}
        </View>
      ) : null}
      {event.description ? <Text style={styles.body}>{event.description}</Text> : null}
      {event.info ? <Text style={styles.info}>{event.info}</Text> : null}
      <EventInterestButtons eventId={event.id} />
    </Card>
  );
}

const styles = StyleSheet.create({
  when: { ...typography.eyebrow, color: colors.gold },
  name: { ...typography.title, color: colors.text },
  venueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  venueLink: { minHeight: 44, justifyContent: 'center', flexShrink: 1 },
  venue: { ...typography.body, color: colors.pinkLight },
  body: { ...typography.body, color: colors.mutedStrong },
  info: { ...typography.bodySmall, color: colors.muted },
});
