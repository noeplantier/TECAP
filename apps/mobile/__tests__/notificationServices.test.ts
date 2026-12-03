export {};

function load() {
  jest.resetModules();
  const calls: Array<[string, unknown[]]> = [];
  let result: { data: unknown; error: unknown } = { data: [], error: null };
  const proxy: Record<string, unknown> = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === 'then') return (resolve: (v: unknown) => void) => resolve(result);
        return (...args: unknown[]) => {
          calls.push([prop, args]);
          return proxy;
        };
      },
    },
  );
  jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled: true }));
  jest.doMock('../src/lib/supabase', () => ({
    supabase: {
      auth: {
        getSession: jest
          .fn()
          .mockResolvedValue({ data: { session: { user: { id: 'me' } } }, error: null }),
      },
      from: () => proxy,
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const services = require('../src/services') as typeof import('../src/services');
  return { services, calls, answer: (data: unknown) => (result = { data, error: null }) };
}

const filters = (calls: Array<[string, unknown[]]>) =>
  calls.filter(([name]) => name === 'eq').map(([, args]) => args);

describe('notification services', () => {
  it('delete one is scoped to the row and to the person', async () => {
    const { services, calls } = load();
    await services.deleteNotification('n1');
    expect(calls.some(([name]) => name === 'delete')).toBe(true);
    expect(filters(calls)).toEqual([
      ['id', 'n1'],
      ['user_id', 'me'],
    ]);
  });

  it('delete all is scoped to the person', async () => {
    const { services, calls } = load();
    await services.deleteAllNotifications();
    expect(filters(calls)).toEqual([['user_id', 'me']]);
  });

  it('pages newest first and returns a cursor only when more exist', async () => {
    const { services, calls, answer } = load();
    const rows = Array.from({ length: services.NOTIFICATIONS_PAGE_SIZE + 1 }, (_, i) => ({
      id: String(i),
      created_at: `t${i}`,
    }));
    answer(rows);
    const first = await services.fetchNotificationsPage(null);
    expect(first.items).toHaveLength(services.NOTIFICATIONS_PAGE_SIZE);
    expect(first.nextCursor).toBe(`t${services.NOTIFICATIONS_PAGE_SIZE - 1}`);
    answer(rows.slice(0, 2));
    await expect(services.fetchNotificationsPage('t5')).resolves.toMatchObject({
      nextCursor: null,
    });
    expect(calls).toContainEqual(['lt', ['created_at', 't5']]);
  });
});
