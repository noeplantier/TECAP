import { StyleSheet, Text, View } from 'react-native';
import type { AgendaEvent } from '../../lib/agenda';
import { categoryLabel, formatEventWhen } from '../../lib/pro';
import { colors, spacing, typography } from '../../theme';
import { Tappable } from '../ui/Tappable';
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
  const summary = (
    <View style={styles.open}>
      <Text style={styles.when}>{formatEventWhen(event.startsAt)}</Text>
      <Text style={styles.name} accessibilityRole='header'>
        {event.name}
      </Text>
      {showVenue ? (
        <View style={styles.venueRow}>
          <Text style={styles.venue}>
            {event.venueName}
            {onOpenVenue ? '  ›' : ''}
          </Text>
          {label ? (
            <View>
              <Badge label={label} tone='gold' />
            </View>
          ) : null}
        </View>
      ) : null}
      {event.description ? <Text style={styles.body}>{event.description}</Text> : null}
      {event.info ? <Text style={styles.info}>{event.info}</Text> : null}
    </View>
  );
  return (
    <Card tone='pink' testID={`agenda-event-${event.id}`}>
      {onOpenVenue ? (
        // The whole announcement opens the venue; the interest buttons stay apart from it.
        <Tappable
          onPress={() => onOpenVenue(event)}
          accessibilityRole='link'
          accessibilityLabel={`Voir la fiche de ${event.venueName}`}
          style={styles.open}
          testID={`agenda-venue-${event.id}`}
        >
          {summary}
        </Tappable>
      ) : (
        summary
      )}
      <EventInterestButtons eventId={event.id} />
    </Card>
  );
}

const styles = StyleSheet.create({
  open: { gap: spacing.xs },
  when: { ...typography.eyebrow, color: colors.gold },
  name: { ...typography.title, color: colors.text },
  venueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  venue: { ...typography.body, color: colors.pinkLight },
  body: { ...typography.body, color: colors.mutedStrong },
  info: { ...typography.bodySmall, color: colors.muted },
});
