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

export type ConversationGroup = { category: string; rows: ConversationRow[] };

const CATEGORY_ORDER = ['Nouveaux matchs', 'Aujourd’hui', 'Cette semaine', 'Plus anciens'] as const;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Groups by recency; inside a group the newest activity comes first. */
export function groupConversationRows(
  rows: ConversationRow[],
  now: Date = new Date(),
): ConversationGroup[] {
  const todayStart = startOfDay(now).getTime();
  const weekStart = startOfDay(now);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const categoryFor = (row: ConversationRow) => {
    if (row.lastAt === null) return CATEGORY_ORDER[0];
    if (row.lastAt >= todayStart) return CATEGORY_ORDER[1];
    if (row.lastAt >= weekStart.getTime()) return CATEGORY_ORDER[2];
    return CATEGORY_ORDER[3];
  };
  return CATEGORY_ORDER.map((category) => ({
    category: category as string,
    rows: rows
      .filter((row) => categoryFor(row) === category)
      .sort((a, b) => (b.lastAt ?? b.matchedAt) - (a.lastAt ?? a.matchedAt)),
  })).filter((group) => group.rows.length > 0);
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
