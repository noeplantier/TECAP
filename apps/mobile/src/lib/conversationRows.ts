export type ConversationRow = {
  id: string;
  name: string;
  photo: string;
  city: string;
  /** Time of the last message, or null for a match nobody wrote in yet. */
  lastAt: number | null;
  matchedAt: number;
  text: string | null;
  /** Did the person send the last message? null when there is none. */
  sent: boolean | null;
  unread: number;
};

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export type InboxTab = 'primary' | 'general';

/** A conversation is "active" for this long after its last message. */
const ACTIVE_WINDOW_MS = 7 * 86_400_000;

/**
 * Principal: new matches, anything unread and conversations active in the last 7 days.
 * Général: older conversations that are fully read. Every conversation lands in exactly one tab,
 * newest activity first, so nothing is hidden or duplicated.
 */
export function splitInbox(
  rows: ConversationRow[],
  now: Date = new Date(),
): Record<InboxTab, ConversationRow[]> {
  const result: Record<InboxTab, ConversationRow[]> = { primary: [], general: [] };
  for (const row of rows) {
    const active =
      row.lastAt === null || row.unread > 0 || row.lastAt >= now.getTime() - ACTIVE_WINDOW_MS;
    result[active ? 'primary' : 'general'].push(row);
  }
  const byActivity = (a: ConversationRow, b: ConversationRow) =>
    (b.lastAt ?? b.matchedAt) - (a.lastAt ?? a.matchedAt);
  result.primary.sort(byActivity);
  result.general.sort(byActivity);
  return result;
}

export function previewFor(row: ConversationRow): string {
  if (row.text === null) return 'Nouveau match · commence la conversation';
  const prefix = row.sent === null ? '' : row.sent ? 'Toi : ' : '';
  return `${prefix}${row.text}`;
}

export function unreadTotal(rows: ConversationRow[]): number {
  return rows.reduce((total, row) => total + row.unread, 0);
}

export function formatConversationTime(timestamp: number | null, now: Date = new Date()): string {
  if (timestamp === null) return 'nouveau';
  const date = new Date(timestamp);
  const age = startOfDay(now).getTime() - startOfDay(date).getTime();
  if (age <= 0) return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (age === 86_400_000) return 'Hier';
  if (age < 7 * 86_400_000) return date.toLocaleDateString('fr-FR', { weekday: 'short' });
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
