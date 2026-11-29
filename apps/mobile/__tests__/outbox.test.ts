import { useOutbox, type OutboxItem } from '../src/state/useOutbox';

const item = (id: string, status: OutboxItem['status'] = 'sending'): OutboxItem => ({
  clientMessageId: id,
  body: `body ${id}`,
  createdAt: 1,
  status,
});

beforeEach(() => useOutbox.getState().clear());

describe('outbox', () => {
  it('keeps messages per conversation and replaces an item with the same key', () => {
    const { add } = useOutbox.getState();
    add('m1', item('a'));
    add('m1', item('a'));
    add('m2', item('b'));
    expect(useOutbox.getState().byMatch.m1).toHaveLength(1);
    expect(useOutbox.getState().byMatch.m2).toHaveLength(1);
  });

  it('moves an item through sending, failed and sent', () => {
    const { add, setStatus } = useOutbox.getState();
    add('m1', item('a'));
    setStatus('m1', 'a', 'failed');
    expect(useOutbox.getState().byMatch.m1![0]!.status).toBe('failed');
    setStatus('m1', 'a', 'sent');
    expect(useOutbox.getState().byMatch.m1![0]!.status).toBe('sent');
  });

  it('only prunes sent items the server returned, never a failed or sending one', () => {
    const { add, prune } = useOutbox.getState();
    add('m1', item('sent-and-known', 'sent'));
    add('m1', item('sent-unknown', 'sent'));
    add('m1', item('failed-known', 'failed'));
    add('m1', item('sending-known', 'sending'));
    prune('m1', new Set(['sent-and-known', 'failed-known', 'sending-known']));
    expect(useOutbox.getState().byMatch.m1!.map((i) => i.clientMessageId)).toEqual([
      'sent-unknown',
      'failed-known',
      'sending-known',
    ]);
  });

  it('removes a discarded message', () => {
    const { add, remove } = useOutbox.getState();
    add('m1', item('a', 'failed'));
    remove('m1', 'a');
    expect(useOutbox.getState().byMatch.m1).toEqual([]);
  });
});
