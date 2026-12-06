import { zoneBySlug } from './zones';

/**
 * Figures of the field campaign: counts per venue and period. Counts only. Nothing here can
 * name a person, and the CSV export is built from the same rows the screen shows.
 */
export type Figures = {
  venueId: string;
  venueName: string;
  citySlug: string;
  scans: number;
  registrations: number;
  validated: number;
  /** Confirmed sign-ups per scan, 0 to 1; null while there is no scan. */
  conversion: number | null;
};

export type PeriodKey = '7d' | '30d' | 'all';
export const PERIODS: readonly { key: PeriodKey; label: string; days: number | null }[] = [
  { key: '7d', label: '7 jours', days: 7 },
  { key: '30d', label: '30 jours', days: 30 },
  { key: 'all', label: 'Depuis le début', days: null },
];

export function periodLabel(key: PeriodKey): string {
  return PERIODS.find((period) => period.key === key)?.label ?? key;
}

/** The start of a period as an ISO date; undefined means "since the beginning". */
export function periodStart(key: PeriodKey, now: Date = new Date()): string | undefined {
  const days = PERIODS.find((period) => period.key === key)?.days ?? null;
  return days === null ? undefined : new Date(now.getTime() - days * 86_400_000).toISOString();
}

export function cityName(slug: string): string {
  return zoneBySlug(slug)?.name ?? slug;
}

export type Totals = { scans: number; registrations: number; validated: number };

export function sumFigures(rows: readonly Pick<Figures, keyof Totals>[]): Totals {
  return rows.reduce<Totals>(
    (sum, row) => ({
      scans: sum.scans + row.scans,
      registrations: sum.registrations + row.registrations,
      validated: sum.validated + row.validated,
    }),
    { scans: 0, registrations: 0, validated: 0 },
  );
}

/** "50 %" for 0.5, "12,5 %" for 0.125, "—" when nothing was scanned. */
export function percent(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return '—';
  const value = Math.round(ratio * 1000) / 10;
  return `${String(value).replace('.', ',')} %`;
}

export function conversionOf(totals: Totals): number | null {
  return totals.scans === 0 ? null : totals.validated / totals.scans;
}

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (starting with = + - @) gets a
 * quote in front, so a venue called "=HYPERLINK(...)" stays a name.
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The ranking as a CSV a French spreadsheet opens directly: semicolons, UTF-8 with a byte order
 * mark, decimal comma. The last line is the total of the lines above it.
 */
/** Byte order mark: tells a spreadsheet the file is UTF-8, so accents survive. */
const BOM = String.fromCharCode(0xfeff);

export function figuresCsv(rows: readonly Figures[]): string {
  const header = ['Lieu', 'Ville', 'Scans', 'Préinscriptions', 'Validées', 'Conversion (%)'];
  const rate = (ratio: number | null) =>
    ratio === null ? '' : String(Math.round(ratio * 1000) / 10).replace('.', ',');
  const lines = rows.map((row) =>
    [
      row.venueName,
      cityName(row.citySlug),
      row.scans,
      row.registrations,
      row.validated,
      rate(row.conversion),
    ]
      .map(csvCell)
      .join(';'),
  );
  const totals = sumFigures(rows);
  lines.push(
    ['Total', '', totals.scans, totals.registrations, totals.validated, rate(conversionOf(totals))]
      .map(csvCell)
      .join(';'),
  );
  return `${BOM}${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}

export function csvFileName(
  period: PeriodKey,
  city: string | null,
  now: Date = new Date(),
): string {
  const day = now.toISOString().slice(0, 10);
  return `tecap-chiffres-${city ?? 'toutes-villes'}-${period}-${day}.csv`;
}
