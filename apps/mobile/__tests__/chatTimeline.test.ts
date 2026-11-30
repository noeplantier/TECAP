import { buildTimeline, type TimelineMessage } from '../src/lib/chatTimeline';
import type { ChatMessageRecord } from '../src/services/chat';
import type { CatchRequest } from '../src/services/invitations';
import type { OutboxItem } from '../src/state/useOutbox';

const server = (
  id: string,
  at: string,
  senderId: string,
  extra: Partial<ChatMessageRecord> = {},
): ChatMessageRecord => ({
  id,
  matchId: 'm1',
  senderId,
  body: id,
  createdAt: at,
  readAt: null,
  clientMessageId: null,
  ...extra,
});
const pending = (
  clientMessageId: string,
  createdAt: number,
  status: OutboxItem['status'],
): OutboxItem => ({
  clientMessageId,
  body: clientMessageId,
  createdAt,
  status,
});
const request = (
  id: string,
  createdAt: string,
  status: CatchRequest['status'] = 'pending',
): CatchRequest => ({
  id,
  matchId: 'm1',
  senderId: 'them',
  receiverId: 'me',
  intent: 'verre',
  status,
  expiresAt: '2026-11-30T00:00:00Z',
  createdAt,
});
const messages = (items: ReturnType<typeof buildTimeline>) =>
  items.filter((item): item is TimelineMessage => item.kind === 'message');

describe('buildTimeline', () => {
  it('lists newest first and tells mine from theirs', () => {
    const items = buildTimeline({
      serverMessages: [
        server('new', '2026-11-29T10:00:00Z', 'me'),
        server('old', '2026-11-29T09:00:00Z', 'them'),
      ],
      outbox: [],
      requests: [],
      userId: 'me',
    });
    expect(messages(items).map((m) => [m.text, m.mine])).toEqual([
      ['new', true],
      ['old', false],
    ]);
  });

  it('shows an unconfirmed message once, and hides it when the server returns it (no double message)', () => {
    const input = {
      serverMessages: [] as ChatMessageRecord[],
      outbox: [pending('key-1', Date.parse('2026-11-29T10:00:00Z'), 'sending')],
      requests: [],
      userId: 'me',
    };
    expect(messages(buildTimeline(input)).map((m) => m.status)).toEqual(['sending']);
    const confirmed = buildTimeline({
      ...input,
      serverMessages: [server('s1', '2026-11-29T10:00:01Z', 'me', { clientMessageId: 'key-1' })],
    });
    expect(messages(confirmed)).toHaveLength(1);
    expect(messages(confirmed)[0]!.status).toBe('sent');
  });

  it('keeps a failed message visible with its state', () => {
    const items = buildTimeline({
      serverMessages: [server('a', '2026-11-29T09:00:00Z', 'them')],
      outbox: [pending('key-2', Date.parse('2026-11-29T10:00:00Z'), 'failed')],
      requests: [],
      userId: 'me',
    });
    const failed = messages(items)[0]!;
    expect(failed).toMatchObject({ status: 'failed', showStatus: true, mine: true });
  });

  it('shows Envoyé or Lu on the last own message only', () => {
    const items = buildTimeline({
      serverMessages: [
        server('m3', '2026-11-29T10:03:00Z', 'me', { readAt: '2026-11-29T10:04:00Z' }),
        server('m2', '2026-11-29T10:02:00Z', 'them'),
        server('m1', '2026-11-29T10:01:00Z', 'me', { readAt: '2026-11-29T10:01:30Z' }),
      ],
      outbox: [],
      requests: [],
      userId: 'me',
    });
    const [last, , first] = messages(items);
    expect(last).toMatchObject({ status: 'read', showStatus: true });
    expect(first).toMatchObject({ status: 'read', showStatus: false });
  });

  it('shows Envoyé until the other person reads', () => {
    const items = buildTimeline({
      serverMessages: [server('m1', '2026-11-29T10:01:00Z', 'me')],
      outbox: [],
      requests: [],
      userId: 'me',
    });
    expect(messages(items)[0]).toMatchObject({ status: 'sent', showStatus: true });
  });

  it('places invitations in the thread by creation time', () => {
    const items = buildTimeline({
      serverMessages: [
        server('late', '2026-11-29T12:00:00Z', 'them'),
        server('early', '2026-11-29T08:00:00Z', 'them'),
      ],
      outbox: [],
      requests: [request('r1', '2026-11-29T10:00:00Z')],
      userId: 'me',
    });
    expect(items.map((item) => (item.kind === 'message' ? item.text : 'invitation'))).toEqual([
      'late',
      'invitation',
      'early',
    ]);
  });
});
