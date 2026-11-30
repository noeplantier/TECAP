import {
  compareNewestFirst,
  flattenMessages,
  markIncomingRead,
  mergeMessage,
  type MessagesCache,
} from '../src/lib/chatCache';
import type { ChatMessageRecord } from '../src/services/chat';

const message = (
  id: string,
  at: string,
  overrides: Partial<ChatMessageRecord> = {},
): ChatMessageRecord => ({
  id,
  matchId: 'm1',
  senderId: 'them',
  body: `body ${id}`,
  createdAt: at,
  readAt: null,
  clientMessageId: null,
  ...overrides,
});

const cache = (...pages: ChatMessageRecord[][]): MessagesCache => ({
  pages: pages.map((messages) => ({ messages, nextCursor: null })),
  pageParams: pages.map(() => null),
});

describe('mergeMessage', () => {
  it('inserts a new message at the right place, newest first', () => {
    const base = cache([
      message('b', '2026-11-29T10:00:00Z'),
      message('a', '2026-11-29T09:00:00Z'),
    ]);
    const merged = mergeMessage(base, message('c', '2026-11-29T09:30:00Z'))!;
    expect(merged.pages[0]!.messages.map((m) => m.id)).toEqual(['b', 'c', 'a']);
  });

  it('never duplicates a message that arrives twice (event, refetch and own reply)', () => {
    const base = cache([message('a', '2026-11-29T09:00:00Z')]);
    const once = mergeMessage(base, message('b', '2026-11-29T10:00:00Z'))!;
    const twice = mergeMessage(once, message('b', '2026-11-29T10:00:00Z'))!;
    expect(flattenMessages(twice).map((m) => m.id)).toEqual(['b', 'a']);
  });

  it('updates a message in place and never turns a read receipt back to unread', () => {
    const base = cache([message('a', '2026-11-29T09:00:00Z', { readAt: '2026-11-29T09:05:00Z' })]);
    const merged = mergeMessage(base, message('a', '2026-11-29T09:00:00Z', { readAt: null }))!;
    expect(merged.pages[0]!.messages[0]!.readAt).toBe('2026-11-29T09:05:00Z');
    const read = mergeMessage(
      cache([message('a', '2026-11-29T09:00:00Z')]),
      message('a', '2026-11-29T09:00:00Z', { readAt: '2026-11-29T09:10:00Z' }),
    )!;
    expect(read.pages[0]!.messages[0]!.readAt).toBe('2026-11-29T09:10:00Z');
  });

  it('updates a message that lives in an older page', () => {
    const base = cache(
      [message('b', '2026-11-29T10:00:00Z')],
      [message('a', '2026-11-29T09:00:00Z')],
    );
    const merged = mergeMessage(base, message('a', '2026-11-29T09:00:00Z', { readAt: 'x' }))!;
    expect(merged.pages[1]!.messages[0]!.readAt).toBe('x');
    expect(merged.pages[0]!.messages).toHaveLength(1);
  });

  it('does nothing when nothing is cached yet', () => {
    expect(mergeMessage(undefined, message('a', '2026-11-29T09:00:00Z'))).toBeUndefined();
  });

  it('orders messages with the same timestamp by id, so the order is stable', () => {
    const same = '2026-11-29T09:00:00Z';
    expect(compareNewestFirst(message('a', same), message('b', same))).toBeGreaterThan(0);
    expect(compareNewestFirst(message('b', same), message('a', same))).toBeLessThan(0);
  });

  it('compares timestamps by instant, not by text', () => {
    const a = message('a', '2026-11-29T10:00:00+00:00');
    const b = message('b', '2026-11-29T10:30:00.000Z');
    expect(compareNewestFirst(a, b)).toBeGreaterThan(0);
  });
});

describe('flattenMessages and markIncomingRead', () => {
  it('flattens pages without duplicates', () => {
    const data = cache(
      [message('b', '2026-11-29T10:00:00Z')],
      [message('b', '2026-11-29T10:00:00Z'), message('a', '2026-11-29T09:00:00Z')],
    );
    expect(flattenMessages(data).map((m) => m.id)).toEqual(['b', 'a']);
    expect(flattenMessages(undefined)).toEqual([]);
  });

  it("marks only the other person's unread messages as read", () => {
    const data = cache([
      message('mine', '2026-11-29T10:00:00Z', { senderId: 'me' }),
      message('theirs', '2026-11-29T09:00:00Z'),
    ]);
    const read = markIncomingRead(data, 'me', '2026-11-29T11:00:00Z')!;
    const byId = Object.fromEntries(flattenMessages(read).map((m) => [m.id, m.readAt]));
    expect(byId).toEqual({ mine: null, theirs: '2026-11-29T11:00:00Z' });
  });
});
