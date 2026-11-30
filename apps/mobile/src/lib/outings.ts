/** Plans a person can share for the evening. "Nothing planned" is simply not publishing. */
export const OUTING_OPTIONS = [
  'Verre / bar',
  'Restaurant',
  'Concert',
  'Club',
  'Match',
  'Plage',
  'Chill',
  'Entre amis',
  'Autre',
] as const;

/** Statuses cannot last more than 12 hours (enforced by the server as well). */
export const MAX_STATUS_MINUTES = 12 * 60;
export const STATUS_DURATIONS = [30, 60, 120, 240, 480] as const;

const TYPE_LABELS: Record<string, string> = {
  bar: 'Verre / bar',
  restaurant: 'Restaurant',
  concert: 'Concert',
  club: 'Club',
  match: 'Match',
  beach: 'Plage',
  chill: 'Chill',
  other: 'Autre',
};

/** Human label of a stored status type; never shows the raw database key. */
export function statusTypeLabel(statusType: string): string {
  if (TYPE_LABELS[statusType]) return TYPE_LABELS[statusType]!;
  return (OUTING_OPTIONS as readonly string[]).includes(statusType) ? statusType : 'Autre';
}

export function durationLabel(minutes: number): string {
  return minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;
}

/** "23:15" for an instant, in the person's locale. */
export function clockTime(at: number | string | Date): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
