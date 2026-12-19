import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMyEventInterest, useSetEventInterest } from '../../hooks';
import { nextInterest } from '../../lib/agenda';
import { describeError } from '../../services';
import { colors, spacing, typography } from '../../theme';
import { Pill } from '../ui';

/**
 * "Ça m'intéresse" and "J'y vais" for one event. The choice shows at once; when the server
 * refuses it comes back to what it was, with a message. One state per event: the other button
 * is released when one is chosen, and pressing the lit one clears it.
 */
export function EventInterestButtons({ eventId }: { eventId: string }) {
  const mine = useMyEventInterest();
  const set = useSetEventInterest();
  const [error, setError] = useState<string | null>(null);
  const current = mine.data?.[eventId] ?? null;

  const press = (pressed: 'interested' | 'going') => {
    // A second tap while the first is on its way would race it.
    if (set.isPending) return;
    setError(null);
    set.mutate(
      { eventId, kind: nextInterest(current, pressed) },
      {
        onError: (failure) =>
          setError(`${describeError(failure).message} Ton choix n’a pas été enregistré.`),
      },
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row} accessibilityRole='radiogroup'>
        <Pill
          label='Ça m’intéresse'
          role='radio'
          selected={current === 'interested'}
          disabled={set.isPending}
          onPress={() => press('interested')}
          testID={`interest-interested-${eventId}`}
        />
        <Pill
          label='J’y vais'
          tone='gold'
          role='radio'
          selected={current === 'going'}
          disabled={set.isPending}
          onPress={() => press('going')}
          testID={`interest-going-${eventId}`}
        />
      </View>
      {error ? (
        <Text style={styles.error} accessibilityRole='alert' testID={`interest-error-${eventId}`}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  error: { ...typography.caption, color: colors.danger },
});
