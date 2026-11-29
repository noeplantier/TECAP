export {};

type Mocks = {
  rpc: jest.Mock;
  invoke: jest.Mock;
  getSession: jest.Mock;
};

function load(options: { backend: boolean }) {
  jest.resetModules();
  const mocks: Mocks = {
    rpc: jest.fn(),
    invoke: jest.fn().mockResolvedValue({ data: null, error: null }),
    getSession: jest.fn().mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    }),
  };
  jest.doMock('../src/lib/runtime', () => ({
    isBackendEnabled: options.backend,
    isDemoMode: !options.backend,
    isMisconfigured: false,
    appMode: options.backend ? 'backend' : 'demo',
  }));
  jest.doMock('../src/lib/supabase', () => ({
    isSupabaseConfigured: options.backend,
    supabase: {
      auth: { getSession: mocks.getSession },
      rpc: mocks.rpc,
      functions: { invoke: mocks.invoke },
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after doMock on purpose.
  const services = require('../src/services') as typeof import('../src/services');
  return { services, mocks };
}

describe('services in demo mode', () => {
  it('never reaches the Supabase client', async () => {
    const { services, mocks } = load({ backend: false });
    await expect(services.sendMessage({ matchId: 'm1', body: 'salut' })).rejects.toMatchObject({
      name: 'BackendUnavailableError',
    });
    await expect(services.recordSwipe('p1', 'like')).rejects.toMatchObject({
      name: 'BackendUnavailableError',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.getSession).not.toHaveBeenCalled();
  });
});

describe('chat service', () => {
  it('rejects when the network fails, so no success can be shown', async () => {
    const { services, mocks } = load({ backend: true });
    mocks.rpc.mockResolvedValue({ data: null, error: new TypeError('Network request failed') });
    await expect(services.sendMessage({ matchId: 'm1', body: 'salut' })).rejects.toBeInstanceOf(
      TypeError,
    );
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('rejects when the server answers without a message id', async () => {
    const { services, mocks } = load({ backend: true });
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    await expect(services.sendMessage({ matchId: 'm1', body: 'salut' })).rejects.toThrow();
  });

  it('sends the same idempotency key on a retry of the same message', async () => {
    const { services, mocks } = load({ backend: true });
    const clientMessageId = services.newClientMessageId();
    mocks.rpc
      .mockResolvedValueOnce({ data: null, error: new TypeError('Network request failed') })
      .mockResolvedValueOnce({ data: { id: 'msg-1' }, error: null });
    await expect(
      services.sendMessage({ matchId: 'm1', body: 'salut', clientMessageId }),
    ).rejects.toBeDefined();
    await expect(
      services.sendMessage({ matchId: 'm1', body: 'salut', clientMessageId }),
    ).resolves.toMatchObject({ id: 'msg-1', body: 'salut', matchId: 'm1', clientMessageId });
    const keys = mocks.rpc.mock.calls.map(([, args]) => args.p_client_message_id);
    expect(keys).toEqual([clientMessageId, clientMessageId]);
  });

  it('still succeeds when only the best-effort push fails', async () => {
    const { services, mocks } = load({ backend: true });
    mocks.rpc.mockResolvedValue({ data: { id: 'msg-2' }, error: null });
    mocks.invoke.mockRejectedValue(new Error('push down'));
    await expect(services.sendMessage({ matchId: 'm1', body: 'salut' })).resolves.toMatchObject({
      id: 'msg-2',
      body: 'salut',
      matchId: 'm1',
    });
  });

  it('generates distinct UUID v4 keys', () => {
    const { services } = load({ backend: true });
    const a = services.newClientMessageId();
    const b = services.newClientMessageId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a).not.toBe(b);
  });
});

describe('swipe service', () => {
  it('returns the real match id and surfaces server refusals instead of hiding them', async () => {
    const { services, mocks } = load({ backend: true });
    mocks.rpc.mockResolvedValueOnce({
      data: { allowed: true, matched: true, reason: 'recorded', match_id: 'match-9' },
      error: null,
    });
    await expect(services.recordSwipe('p1', 'like')).resolves.toMatchObject({
      allowed: true,
      matched: true,
      matchId: 'match-9',
    });
    mocks.rpc.mockResolvedValueOnce({
      data: { allowed: false, matched: false, reason: 'daily_limit' },
      error: null,
    });
    await expect(services.recordSwipe('p2', 'like')).resolves.toMatchObject({
      allowed: false,
      reason: 'daily_limit',
    });
  });

  it('treats a missing session as an error, not as an anonymous success', async () => {
    const { services, mocks } = load({ backend: true });
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    await expect(services.requireUserId()).rejects.toMatchObject({ name: 'SessionMissingError' });
  });
});
