import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  DEFAULT_DISCOVER_FILTERS,
  DISTANCE_CHOICES,
  MAX_AGE,
  MIN_AGE,
  normalizeFilters,
  type DiscoverFilters,
} from '../../lib/discoveryFilters';
import { colors, radius, spacing } from '../../theme';

function Stepper({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperControls}>
        <Pressable
          onPress={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          accessibilityRole='button'
          accessibilityLabel={`${label} : diminuer`}
          style={[styles.round, value <= min && styles.disabled]}
        >
          <Text style={styles.roundText}>−</Text>
        </Pressable>
        <Text style={styles.stepperValue} accessibilityLabel={`${label} ${value} ans`}>
          {value}
        </Text>
        <Pressable
          onPress={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          accessibilityRole='button'
          accessibilityLabel={`${label} : augmenter`}
          style={[styles.round, value >= max && styles.disabled]}
        >
          <Text style={styles.roundText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Age and approximate distance. Distance uses the zone or the coarse position the person chose
 * to share, never a precise location, and is unavailable until they share one.
 */
export function FiltersSheet({
  visible,
  filters,
  distanceAvailable,
  onApply,
  onClose,
}: {
  visible: boolean;
  filters: DiscoverFilters;
  distanceAvailable: boolean;
  onApply: (filters: DiscoverFilters) => void;
  onClose: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [draft, setDraft] = useState(filters);
  useEffect(() => {
    if (visible) setDraft(filters);
  }, [visible, filters]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole='button'
          accessibilityLabel='Fermer les filtres'
        />
        <View style={styles.sheet} accessibilityViewIsModal>
          <Text style={styles.title}>Filtres</Text>
          <Stepper
            label='Âge minimum'
            value={draft.minAge}
            min={MIN_AGE}
            max={draft.maxAge}
            onChange={(minAge) => setDraft((d) => ({ ...d, minAge }))}
          />
          <Stepper
            label='Âge maximum'
            value={draft.maxAge}
            min={draft.minAge}
            max={MAX_AGE}
            onChange={(maxAge) => setDraft((d) => ({ ...d, maxAge }))}
          />
          <Text style={styles.section}>Distance approximative</Text>
          <View style={styles.chips}>
            {DISTANCE_CHOICES.map((km) => {
              const selected = draft.maxDistanceKm === km;
              const disabled = !distanceAvailable && km !== null;
              return (
                <Pressable
                  key={km ?? 'all'}
                  onPress={() => setDraft((d) => ({ ...d, maxDistanceKm: km }))}
                  disabled={disabled}
                  accessibilityRole='radio'
                  accessibilityState={{ selected, disabled }}
                  style={[styles.chip, selected && styles.chipOn, disabled && styles.disabled]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextOn]}>
                    {km === null ? 'Toutes' : `${km} km`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hint}>
            {distanceAvailable
              ? 'Calculée côté serveur à partir de la position approximative que chacun a choisi de partager. Jamais de position précise.'
              : 'Partage ta position approximative depuis la carte de Sorties pour filtrer par distance. Rien n’est partagé sans ton accord.'}
          </Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => setDraft(DEFAULT_DISCOVER_FILTERS)}
              accessibilityRole='button'
              style={styles.ghost}
            >
              <Text style={styles.ghostText}>Réinitialiser</Text>
            </Pressable>
            <Pressable
              onPress={() => onApply(normalizeFilters(draft))}
              accessibilityRole='button'
              style={styles.apply}
            >
              <Text style={styles.applyText}>Appliquer</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.surfaceStrong,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '900' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperLabel: { color: colors.text, fontSize: 16, fontWeight: '700' },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepperValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    minWidth: 34,
    textAlign: 'center',
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundText: { color: colors.text, fontSize: 22, fontWeight: '700' },
  section: { color: colors.mutedStrong, fontSize: 14, fontWeight: '700', marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.pink, borderColor: colors.pink },
  chipText: { color: colors.mutedStrong, fontWeight: '700', fontSize: 15 },
  chipTextOn: { color: colors.text },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  disabled: { opacity: 0.4 },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  ghost: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  apply: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: { color: colors.text, fontWeight: '900', fontSize: 15 },
});
