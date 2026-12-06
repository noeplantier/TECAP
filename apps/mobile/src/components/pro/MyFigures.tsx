import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FigureTiles } from '../admin/FigureTiles';
import { ErrorState, LoadingState, Pill } from '../ui';
import { useMyVenueStats } from '../../hooks';
import { PERIODS, periodStart, sumFigures, type PeriodKey } from '../../lib/figures';
import { colors, spacing, typography } from '../../theme';
import { proStyles } from './ProParts';

/**
 * A partner's own figures, read only: how many scans and sign-ups their codes brought. Counts
 * only; nobody is named and no location is shown.
 */
export function MyFigures({ venueId }: { venueId: string }) {
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const from = useMemo(() => periodStart(period), [period]);
  const stats = useMyVenueStats(from);
  const mine = stats.data?.filter((row) => row.venueId === venueId) ?? [];
  return (
    <View style={proStyles.card} testID='pro-figures'>
      <Text style={proStyles.cardTitle}>Ton QR code en chiffres</Text>
      <View style={styles.pills} accessibilityRole='radiogroup'>
        {PERIODS.map((item) => (
          <Pill
            key={item.key}
            label={item.label}
            role='radio'
            selected={item.key === period}
            onPress={() => setPeriod(item.key)}
            testID={`figures-period-${item.key}`}
          />
        ))}
      </View>
      {stats.isLoading ? (
        <LoadingState label='Chargement des chiffres…' />
      ) : stats.isError ? (
        <ErrorState
          error={stats.error}
          title='Chiffres indisponibles'
          onRetry={() => void stats.refetch()}
        />
      ) : (
        <>
          <FigureTiles totals={sumFigures(mine)} testID='my-figures' />
          <Text style={styles.copy}>
            {mine.length === 0 || sumFigures(mine).scans === 0
              ? 'Aucun scan sur cette période. Les chiffres apparaissent dès que ton code est scanné.'
              : 'Des totaux seulement : TÉCAP ne te montre jamais qui a scanné ni où.'}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  copy: { ...typography.bodySmall, color: colors.mutedStrong },
});
