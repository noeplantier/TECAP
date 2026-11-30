export {};

type Channel = { on: jest.Mock; subscribe: jest.Mock };

function load() {
  jest.resetModules();
  const rpc = jest.fn();
  const invoke = jest.fn().mockResolvedValue({});
  let statusCallback: ((status: string) => void) | undefined;
  let changeCallback: ((payload: unknown) => void) | undefined;
  const channel: Channel = {
    on: jest.fn((_type: string, _filter: unknown, cb: (payload: unknown) => void) => {
      changeCallback = cb;
      return channel;
    }),
    subscribe: jest.fn((cb: (status: string) => void) => {
      statusCallback = cb;
      return channel;
    }),
  };
  const removeChannel = jest.fn();
  jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled: true }));
  jest.doMock('../src/lib/supabase', () => ({
    supabase: {
      auth: {
        getSession: jest
          .fn()
          .mockResolvedValue({ data: { session: { user: { id: 'me' } } }, error: null }),
      },
      rpc,
      functions: { invoke },
      channel: () => channel,
      removeChannel,
      storage: {
        from: () => ({ createSignedUrls: jest.fn().mockResolvedValue({ data: [], error: null }) }),
      },
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after doMock on purpose.
  const services = require('../src/services') as typeof import('../src/services');
  return {
    services,
    rpc,
    removeChannel,
    emitStatus: (status: string) => statusCallback?.(status),
    emitChange: (payload: unknown) => changeCallback?.(payload),
  };
}

const row = (id: string, createdAt: string, extra: Record<string, unknown> = {}) => ({
  id,
  match_id: 'm1',
  sender_id: 'them',
  body: `body ${id}`,
  created_at: createdAt,
  read_at: null,
  client_message_id: `client-${id}`,
  ...extra,
});

describe('conversation services', () => {
  it('maps the conversation list: preview, last sender, unread count', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({
      data: [
        {
          match_id: 'm1',
          matched_at: '2026-11-28T10:00:00Z',
          profile_id: 'p1',
          first_name: 'Léa',
          age: 27,
          city: 'Saint-Brieuc',
          bio: 'bio',
          avatar_path: null,
          gender: null,
          seeking: null,
          last_message_id: 'x1',
          last_message_body: 'à ce soir ?',
          last_message_at: '2026-11-29T10:00:00Z',
          last_message_sender_id: 'p1',
          last_message_read_at: null,
          unread_count: 3,
        },
        {
          match_id: 'm2',
          matched_at: '2026-11-29T08:00:00Z',
          profile_id: 'p2',
          first_name: 'Tom',
          age: 30,
          city: 'Guingamp',
          bio: '',
          avatar_path: null,
          gender: null,
          seeking: null,
          last_message_id: null,
          last_message_body: null,
          last_message_at: null,
          last_message_sender_id: null,
          last_message_read_at: null,
          unread_count: 0,
        },
      ],
      error: null,
    });
    const [first, second] = await services.fetchConversationSummaries();
    expect(first).toMatchObject({
      id: 'm1',
      unreadCount: 3,
      lastMessage: { text: 'à ce soir ?', senderId: 'p1' },
    });
    expect(first!.profile.photo).toBe('');
    expect(second).toMatchObject({ id: 'm2', unreadCount: 0, lastMessage: undefined });
  });

  it('pages messages with a stable cursor and stops when a page is not full', async () => {
    const { services, rpc } = load();
    const full = Array.from({ length: 30 }, (_, i) =>
      row(`m${i}`, `2026-11-29T10:${String(59 - i).padStart(2, '0')}:00Z`),
    );
    rpc.mockResolvedValueOnce({ data: full, error: null });
    const first = await services.fetchMessagesPage('m1');
    expect(rpc).toHaveBeenLastCalledWith('get_conversation_messages', {
      p_match_id: 'm1',
      p_before_at: undefined,
      p_before_id: undefined,
      p_limit: 30,
    });
    expect(first.messages).toHaveLength(30);
    expect(first.nextCursor).toEqual({ at: full[29]!.created_at, id: 'm29' });
    rpc.mockResolvedValueOnce({ data: [row('old', '2026-11-28T10:00:00Z')], error: null });
    const second = await services.fetchMessagesPage('m1', first.nextCursor);
    expect(rpc).toHaveBeenLastCalledWith('get_conversation_messages', {
      p_match_id: 'm1',
      p_before_at: full[29]!.created_at,
      p_before_id: 'm29',
      p_limit: 30,
    });
    expect(second.nextCursor).toBeNull();
  });

  it('says the conversation is unavailable instead of inventing a partner', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(services.fetchMatchProfile('m1')).rejects.toMatchObject({
      name: 'ConversationUnavailableError',
    });
  });

  it('returns the server copy of a sent message, with its idempotency key', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({
      data: row('srv', '2026-11-29T10:00:00Z', { sender_id: 'me' }),
      error: null,
    });
    await expect(
      services.sendMessage({ matchId: 'm1', body: 'x', clientMessageId: 'client-srv' }),
    ).resolves.toMatchObject({ id: 'srv', senderId: 'me', clientMessageId: 'client-srv' });
  });
});

describe('safety and invitation services', () => {
  it('blocks and reports through the server and fails loudly', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({ data: null, error: null });
    await services.blockProfile('p1');
    expect(rpc).toHaveBeenCalledWith('block_profile', { p_target: 'p1' });
    rpc.mockResolvedValue({ data: 'report-1', error: null });
    await expect(services.reportProfile({ targetId: 'p1', reason: 'harassment' })).resolves.toBe(
      'report-1',
    );
    rpc.mockResolvedValue({ data: null, error: new TypeError('Network request failed') });
    await expect(services.blockProfile('p1')).rejects.toBeInstanceOf(TypeError);
    await expect(services.reportProfile({ targetId: 'p1', reason: 'spam' })).rejects.toBeInstanceOf(
      TypeError,
    );
  });

  it('never treats a report as stored without an id from the server', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(services.reportProfile({ targetId: 'p1', reason: 'spam' })).rejects.toThrow();
  });

  it('shows a stale pending invitation as expired', async () => {
    const { services, rpc } = load();
    const base = {
      match_id: 'm1',
      sender_id: 'p1',
      receiver_id: 'me',
      intent: 'verre',
      venue_optional: null,
      time_option: null,
      message_optional: null,
      alternative_message_optional: null,
      created_at: '2026-11-29T08:00:00Z',
      responded_at: null,
    };
    rpc.mockResolvedValue({
      data: [
        { ...base, id: 'old', status: 'pending', expires_at: '2020-01-01T00:00:00Z' },
        { ...base, id: 'live', status: 'pending', expires_at: '2999-01-01T00:00:00Z' },
      ],
      error: null,
    });
    const requests = await services.listCatchRequests('m1');
    expect(requests.map((r) => [r.id, r.status])).toEqual([
      ['old', 'expired'],
      ['live', 'pending'],
    ]);
  });

  it('sends an invitation with its idempotency key and answers one', async () => {
    const { services, rpc } = load();
    const stored = {
      id: 'r1',
      match_id: 'm1',
      sender_id: 'me',
      receiver_id: 'p1',
      intent: 'verre',
      venue_optional: 'Le Chai',
      time_option: null,
      message_optional: null,
      alternative_message_optional: null,
      status: 'pending',
      expires_at: '2999-01-01T00:00:00Z',
      created_at: '2026-11-29T08:00:00Z',
      responded_at: null,
    };
    rpc.mockResolvedValue({ data: stored, error: null });
    const sent = await services.sendCatchRequest({
      matchId: 'm1',
      intent: 'verre',
      venue: 'Le Chai',
      clientRequestId: 'k1',
    });
    expect(rpc).toHaveBeenLastCalledWith(
      'send_catch_request',
      expect.objectContaining({ p_client_request_id: 'k1', p_venue: 'Le Chai' }),
    );
    expect(sent).toMatchObject({ id: 'r1', venue: 'Le Chai', status: 'pending' });
    rpc.mockResolvedValue({
      data: { ...stored, status: 'alternative', alternative_message_optional: 'demain ?' },
      error: null,
    });
    await expect(
      services.respondToCatchRequest({
        requestId: 'r1',
        status: 'alternative',
        alternativeMessage: 'demain ?',
      }),
    ).resolves.toMatchObject({ status: 'alternative', alternativeMessage: 'demain ?' });
  });
});

describe('realtime subscription', () => {
  const handlers = () => ({ onMessage: jest.fn(), onReconnect: jest.fn(), onStatus: jest.fn() });

  it('reports a reconnection only after a drop, not on the first join', () => {
    const { services, emitStatus } = load();
    const h = handlers();
    services.subscribeToConversation('m1', h);
    emitStatus('SUBSCRIBED');
    expect(h.onReconnect).not.toHaveBeenCalled();
    emitStatus('CHANNEL_ERROR');
    emitStatus('SUBSCRIBED');
    expect(h.onReconnect).toHaveBeenCalledTimes(1);
    expect(h.onStatus).toHaveBeenCalledWith('reconnecting');
  });

  it('delivers rows as messages and removes the channel once on cleanup', () => {
    const { services, emitChange, removeChannel } = load();
    const h = handlers();
    const unsubscribe = services.subscribeToConversation('m1', h);
    emitChange({ eventType: 'INSERT', new: row('a', '2026-11-29T10:00:00Z') });
    expect(h.onMessage).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a', matchId: 'm1', clientMessageId: 'client-a' }),
    );
    unsubscribe();
    unsubscribe();
    expect(removeChannel).toHaveBeenCalledTimes(1);
  });

  it('ignores status events after cleanup', () => {
    const { services, emitStatus } = load();
    const h = handlers();
    const unsubscribe = services.subscribeToConversation('m1', h);
    unsubscribe();
    h.onStatus.mockClear();
    emitStatus('SUBSCRIBED');
    expect(h.onStatus).not.toHaveBeenCalled();
  });
});
