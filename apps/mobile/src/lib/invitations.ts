import type { CatchIntent, CatchStatus } from '../services/invitations';

export const INTENT_LABELS: Record<CatchIntent, string> = {
  verre: 'Un verre',
  manger: 'Manger ensemble',
  concert: 'Un concert',
  club: 'Sortir en club',
  improviser: 'On improvise',
};

export const STATUS_LABELS: Record<CatchStatus, string> = {
  pending: 'En attente',
  accepted: 'Acceptée',
  declined: 'Refusée',
  alternative: 'Autre idée proposée',
  expired: 'Expirée',
};

/** "HH:MM" of an ISO date, or null when it is invalid. */
export function formatClock(iso: string): string | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** Server default: an invitation is answerable for 8 hours. */
export const INVITATION_VALIDITY_HOURS = 8;

export const TIME_OPTIONS = ['Vers 20 h', 'Vers 21 h', 'Vers 22 h', 'Plus tard'] as const;

export const INTENTS = Object.keys(INTENT_LABELS) as CatchIntent[];
