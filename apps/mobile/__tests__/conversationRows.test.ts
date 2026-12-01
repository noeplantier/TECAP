import {
  formatConversationTime,
  splitInbox,
  previewFor,
  unreadTotal,
  type ConversationRow,
} from '../src/lib/conversationRows';

const NOW = new Date(2026, 10, 29, 15, 0, 0); // Sunday 29 November 2026, local time
const row = (
  id: string,
  lastAt: number | null,
  extra: Partial<ConversationRow> = {},
): ConversationRow => ({
  id,
  name: id,
  photo: '',
  city: 'Saint-Brieuc',
  lastAt,
  matchedAt: lastAt ?? NOW.getTime() - 1000,
  text: lastAt === null ? null : 'salut',
  sent: lastAt === null ? null : false,
  unread: 0,
  ...extra,
});

describe('conversation list', () => {
  it('splits the inbox into two tabs without losing or duplicating a conversation', () => {
    const hour = 3_600_000;
    const rows = [
      row('old-read', NOW.getTime() - 20 * 24 * hour),
      row('old-unread', NOW.getTime() - 20 * 24 * hour, { unread: 1 }),
      row('today-early', NOW.getTime() - 5 * hour),
      row('today-late', NOW.getTime() - 1 * hour),
      row('new-match', null),
    ];
    const tabs = splitInbox(rows, NOW);
    expect(tabs.primary.map((r) => r.id)).toEqual([
      'new-match',
      'today-late',
      'today-early',
      'old-unread',
    ]);
    expect(tabs.general.map((r) => r.id)).toEqual(['old-read']);
    expect(tabs.primary.length + tabs.general.length).toBe(rows.length);
  });

  it('previews the last message, prefixed when the person sent it, and invites to write otherwise', () => {
    expect(previewFor(row('a', 1, { text: 'ça va ?', sent: true }))).toBe('Toi : ça va ?');
    expect(previewFor(row('a', 1, { text: 'ça va ?', sent: false }))).toBe('ça va ?');
    expect(previewFor(row('a', null))).toBe('Nouveau match · commence la conversation');
  });

  it('counts unread messages, not conversations or notifications', () => {
    expect(
      unreadTotal([
        row('a', 1, { unread: 2 }),
        row('b', 1, { unread: 0 }),
        row('c', 1, { unread: 3 }),
      ]),
    ).toBe(5);
  });

  it('formats today as a time, yesterday and older as words', () => {
    expect(formatConversationTime(new Date(2026, 10, 29, 9, 5).getTime(), NOW)).toMatch(/^09:05$/);
    expect(formatConversationTime(new Date(2026, 10, 28, 23, 0).getTime(), NOW)).toBe('Hier');
    expect(formatConversationTime(new Date(2026, 9, 1).getTime(), NOW)).toMatch(/oct/);
    expect(formatConversationTime(null, NOW)).toBe('nouveau');
  });
});
