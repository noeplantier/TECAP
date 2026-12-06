import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AdminGate, type AdminNavigation } from '../components/admin/AdminGate';
import { FigureTiles } from '../components/admin/FigureTiles';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Pill,
  SecondaryButton,
  SectionTitle,
} from '../components/ui';
import { useGlobalCounter, useVenueRanking } from '../hooks';
import {
  cityName,
  csvFileName,
  figuresCsv,
  PERIODS,
  percent,
  periodStart,
  sumFigures,
  type Figures,
  type PeriodKey,
} from '../lib/figures';
import { canExportFiles, downloadText } from '../lib/qrExport';
import { PILOT_ZONES } from '../lib/zones';
import { colors, spacing, typography } from '../theme';

const SECTIONS = [
  { screen: 'AdminVenues', title: 'Lieux partenaires', hint: 'Créer, statut, formule, contact' },
  { screen: 'AdminQr', title: 'Codes QR', hint: 'Créer, imprimer, révoquer' },
  {
    screen: 'AdminPrivacy',
    title: 'Suppression sur demande',
    hint: 'Effacer les données d’une personne',
  },
] as const;

/**
 * TÉCAP admin: the field campaign in numbers. Counts only; nobody is named. The same rows feed
 * the list and the CSV, so what is exported is what is shown.
 */
export function AdminDashboardScreen({ navigation }: { navigation?: AdminNavigation }) {
  return (
    <AdminGate
      navigation={navigation}
      title='Tableau de bord'
      subtitle='Scans, préinscriptions et validations, par lieu.'
    >
      <Dashboard navigation={navigation} />
    </AdminGate>
  );
}

function Dashboard({ navigation }: { navigation?: AdminNavigation }) {
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [city, setCity] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // The start of the period is fixed per selection, so the query key does not change at each render.
  const from = useMemo(() => periodStart(period), [period]);
  const counter = useGlobalCounter(true);
  const ranking = useVenueRanking(true, from, city);
  const rows: Figures[] = ranking.data ?? [];
  const totals = sumFigures(rows);

  const exportCsv = () => {
    if (!canExportFiles()) {
      setNote('L’export est disponible dans le navigateur, pas dans l’application.');
      return;
    }
    downloadText(csvFileName(period, city), figuresCsv(rows));
    setNote('Fichier enregistré : des chiffres agrégés, aucune donnée personnelle.');
  };

  return (
    <>
      <SectionTitle title='Depuis le début, partout' />
      {counter.isLoading ? (
        <LoadingState label='Chargement du compteur…' />
      ) : counter.isError ? (
        <ErrorState
          error={counter.error}
          title='Compteur indisponible'
          onRetry={() => void counter.refetch()}
        />
      ) : counter.data ? (
        <>
          <FigureTiles totals={counter.data} testID='global-counter' />
          <Text style={styles.copy}>
            Le compteur compte aussi les inscriptions arrivées sans code QR. « Validées » : adresse
            e-mail confirmée.
          </Text>
          {counter.data.byCity.map((item) => (
            <Text key={item.city} style={styles.copy} testID={`city-${item.city}`}>
              {cityName(item.city)} : {item.registrations} préinscription
              {item.registrations > 1 ? 's' : ''}, {item.validated} validée
              {item.validated > 1 ? 's' : ''}
            </Text>
          ))}
        </>
      ) : null}

      <SectionTitle title='Par lieu' />
      <View style={styles.pills} accessibilityRole='radiogroup'>
        {PERIODS.map((item) => (
          <Pill
            key={item.key}
            label={item.label}
            role='radio'
            selected={item.key === period}
            onPress={() => setPeriod(item.key)}
            testID={`period-${item.key}`}
          />
        ))}
      </View>
      <View style={styles.pills} accessibilityRole='radiogroup'>
        <Pill
          label='Toutes les villes'
          role='radio'
          selected={city === null}
          onPress={() => setCity(null)}
          testID='city-all'
        />
        {PILOT_ZONES.map((zone) => (
          <Pill
            key={zone.slug}
            label={zone.name}
            role='radio'
            selected={city === zone.slug}
            onPress={() => setCity(zone.slug)}
            testID={`city-filter-${zone.slug}`}
          />
        ))}
      </View>

      {ranking.isLoading ? (
        <LoadingState label='Chargement des lieux…' />
      ) : ranking.isError ? (
        <ErrorState
          error={ranking.error}
          title='Classement indisponible'
          onRetry={() => void ranking.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon='▦'
          title='Aucun lieu à classer'
          body='Crée un lieu partenaire et son code QR : ses chiffres apparaîtront ici.'
        />
      ) : (
        <>
          <FigureTiles totals={totals} testID='period-totals' />
          {rows.map((row, index) => (
            <Card key={row.venueId} testID={`rank-${row.venueId}`}>
              <View style={styles.row}>
                <Text style={styles.rank}>{index + 1}</Text>
                <View style={styles.rowCopy}>
                  <Text style={styles.title}>{row.venueName}</Text>
                  <Text style={styles.copy}>{cityName(row.citySlug)}</Text>
                </View>
                <Text style={styles.rate}>{percent(row.conversion)}</Text>
              </View>
              <Text style={styles.copy}>
                {row.scans} scan{row.scans > 1 ? 's' : ''} · {row.registrations} préinscription
                {row.registrations > 1 ? 's' : ''} · {row.validated} validée
                {row.validated > 1 ? 's' : ''}
              </Text>
            </Card>
          ))}
          <SecondaryButton label='Exporter en CSV' onPress={exportCsv} testID='export-csv' />
        </>
      )}
      {note ? (
        <Text style={styles.copy} accessibilityLiveRegion='polite' testID='dashboard-note'>
          {note}
        </Text>
      ) : null}

      <SectionTitle title='Gérer' />
      {SECTIONS.map((section) => (
        <Pressable
          key={section.screen}
          onPress={() => navigation?.navigate?.(section.screen)}
          accessibilityRole='button'
          testID={`open-${section.screen}`}
          style={styles.link}
        >
          <View style={styles.rowCopy}>
            <Text style={styles.title}>{section.title}</Text>
            <Text style={styles.copy}>{section.hint}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.cardTitle, color: colors.text },
  copy: { ...typography.bodySmall, color: colors.mutedStrong },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowCopy: { flex: 1, gap: 2 },
  rank: { ...typography.title, color: colors.muted, minWidth: 28 },
  rate: { ...typography.cardTitle, color: colors.text },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  chevron: { color: colors.mutedStrong, fontSize: 26 },
});
