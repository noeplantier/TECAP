import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  cancelEveningReminder,
  getEveningReminderEnabled,
  scheduleEveningReminder,
} from '../../lib/notifications';
import { useAppStore } from '../../state/useAppStore';
import { colors, radius } from '../../theme';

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
      <Pressable
        onPress={() => void apply(!enabled, hour)}
        disabled={busy}
        accessibilityRole='switch'
        accessibilityState={{ checked: enabled, disabled: busy }}
        accessibilityLabel='Rappel du soir'
        style={styles.row}
      >
        <View style={styles.copy}>
          <Text style={styles.title}>Rappel du soir</Text>
          <Text style={styles.hint}>
            Une notification par jour pour te demander ce que tu as de prévu. Sur cet appareil
            uniquement.
          </Text>
        </View>
        <View style={[styles.switch, enabled && styles.switchOn]}>
          <View style={[styles.knob, enabled && styles.knobOn]} />
        </View>
      </Pressable>
      <Text style={styles.label}>Heure du rappel</Text>
      <View style={styles.chips} accessibilityRole='radiogroup'>
        {REMINDER_HOURS.map((value) => (
          <Pressable
            key={value}
            onPress={() => (enabled ? void apply(true, value) : setHour(value))}
            disabled={busy}
            accessibilityRole='radio'
            accessibilityState={{ selected: hour === value }}
            style={[styles.chip, hour === value && styles.chipOn]}
          >
            <Text style={[styles.chipText, hour === value && styles.chipTextOn]}>{value} h</Text>
          </Pressable>
        ))}
      </View>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  copy: { flex: 1 },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  hint: { color: colors.mutedStrong, fontSize: 13, lineHeight: 19, marginTop: 3 },
  switch: {
    width: 52,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceSoft,
    padding: 3,
    justifyContent: 'center',
  },
  switchOn: { backgroundColor: colors.pink },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.text },
  knobOn: { alignSelf: 'flex-end' },
  label: { color: colors.mutedStrong, fontSize: 13, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.pinkWash, borderColor: colors.pink },
  chipText: { color: colors.mutedStrong, fontSize: 15 },
  chipTextOn: { color: colors.text, fontWeight: '800' },
  feedback: { color: colors.mutedStrong, fontSize: 13, lineHeight: 19 },
  error: { color: colors.danger },
});
