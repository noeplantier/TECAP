import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import {
  cancelEveningReminder,
  getEveningReminderEnabled,
  scheduleEveningReminder,
} from '../../lib/notifications';
import { useAppStore } from '../../state/useAppStore';
import { colors } from '../../theme';
import { Dropdown, ToggleRow } from '../ui';

export const REMINDER_HOURS = [17, 18, 19, 20, 21] as const;

/** Daily "T'as quoi de prévu ce soir ?" reminder, on this device only, at the chosen hour. */
export function ReminderSettings() {
  const hour = useAppStore((state) => state.reminderHour);
  const setHour = useAppStore((state) => state.setReminderHour);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const unavailable = Platform.OS === 'web';

  useEffect(() => {
    let mounted = true;
    void getEveningReminderEnabled()
      .then((value) => mounted && setEnabled(value))
      .catch(() => mounted && setEnabled(false));
    return () => {
      mounted = false;
    };
  }, []);

  const apply = async (nextEnabled: boolean, nextHour: number) => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (!nextEnabled) {
        const result = await cancelEveningReminder();
        if (result.status === 'disabled') setEnabled(false);
        else
          setFeedback({
            kind: 'error',
            text: 'Le rappel ne peut pas être modifié sur cet appareil.',
          });
        return;
      }
      const result = await scheduleEveningReminder(nextHour);
      if (result.status === 'scheduled') {
        setEnabled(true);
        setHour(nextHour);
        setFeedback({ kind: 'info', text: `Rappel actif chaque jour à ${nextHour} h.` });
      } else if (result.status === 'denied') {
        setEnabled(false);
        setFeedback({
          kind: 'error',
          text: 'Les notifications sont refusées. Autorise-les dans les réglages de ton appareil pour activer le rappel.',
        });
      } else {
        setEnabled(false);
        setFeedback({ kind: 'error', text: 'Le rappel n’est pas disponible sur cet appareil.' });
      }
    } catch {
      setFeedback({ kind: 'error', text: 'Le rappel n’a pas pu être modifié. Réessaie.' });
    } finally {
      setBusy(false);
    }
  };

  if (unavailable)
    return (
      <View style={styles.box}>
        <Text style={styles.title}>Rappel du soir</Text>
        <Text style={styles.hint}>
          Le rappel quotidien est disponible dans l’application mobile, pas sur le web.
        </Text>
      </View>
    );

  return (
    <View style={styles.box} testID='reminder-settings'>
      <ToggleRow
        label='Rappel du soir'
        hint='Une notification par jour pour te demander ce que tu as de prévu. Sur cet appareil uniquement.'
        value={enabled}
        disabled={busy}
        onChange={(next) => void apply(next, hour)}
        testID='reminder-toggle'
      />
      <Dropdown
        label='Heure du rappel'
        value={String(hour)}
        options={REMINDER_HOURS.map((value) => ({ value: String(value), label: `${value} h` }))}
        onChange={(value) => (enabled ? void apply(true, Number(value)) : setHour(Number(value)))}
        disabled={busy}
        testID='reminder-hour'
      />
      {feedback ? (
        <Text
          style={[styles.feedback, feedback.kind === 'error' && styles.error]}
          accessibilityLiveRegion='polite'
          accessibilityRole={feedback.kind === 'error' ? 'alert' : undefined}
        >
          {feedback.text}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  hint: { color: colors.mutedStrong, fontSize: 13, lineHeight: 19, marginTop: 3 },
  feedback: { color: colors.mutedStrong, fontSize: 13, lineHeight: 19 },
  error: { color: colors.danger },
});
