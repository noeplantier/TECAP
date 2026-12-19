export {};

type Result = { data: unknown; error: unknown };
function builder(result: Result) {
  const calls: Array<[string, unknown[]]> = [];
  const proxy: Record<string, unknown> = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === 'then') return (resolve: (v: Result) => void) => resolve(result);
        return (...args: unknown[]) => {
          calls.push([prop, args]);
          return proxy;
        };
      },
    },
  );
  return { proxy, calls };
}

function load(tables: Record<string, Result>, rpcResult?: Result) {
  jest.resetModules();
  const built: Record<string, ReturnType<typeof builder>> = {};
  const from = jest.fn(
    (table: string) => (built[table] ??= builder(tables[table] ?? { data: [], error: null })).proxy,
  );
  const rpc = jest.fn().mockResolvedValue(rpcResult ?? { data: null, error: null });
  jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled: true }));
  jest.doMock('../src/lib/supabase', () => ({
    supabase: {
      auth: {
        getSession: jest
          .fn()
          .mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null }),
      },
      from,
      rpc,
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const services = require('../src/services') as typeof import('../src/services');
  return { services, built, from, rpc };
}

const venueRow = {
  id: 'v1',
  name: 'Le Chai',
  city_slug: 'saint-brieuc',
  description: '',
  address: '',
  hours: '',
  vibe: '',
  photo_paths: [],
  category: 'bar',
  latitude: 48.5,
  longitude: -2.7,
  logo_path: null,
  phone: '',
  website: '',
  practical_info: '',
  plan: 'premium',
  entitlements: { secret: true },
  is_published: true,
  is_promoted: true,
};
const eventRow = (id: string, venue_id: string | null) => ({
  id,
  name: `Soirée ${id}`,
  description: '',
  info: 'Entrée libre',
  starts_at: '2030-12-12T20:00:00Z',
  ends_at: '2030-12-13T01:00:00Z',
  venue_id,
  is_published: true,
});

describe('venue services for users', () => {
  it('reads published venues of a city and keeps the plan and the flags out', async () => {
    const { services, built } = load({ venues: { data: [venueRow], error: null } });
    const venues = await services.fetchPublishedVenues('saint-brieuc');
    expect(venues).toHaveLength(1);
    expect(venues[0]).not.toHaveProperty('plan');
    expect(venues[0]).not.toHaveProperty('entitlements');
    expect(venues[0]).not.toHaveProperty('is_promoted');
    const filters = built.venues!.calls.filter(([n]) => n === 'eq').map(([, a]) => a);
    expect(filters).toEqual([
      ['city_slug', 'saint-brieuc'],
      ['is_published', true],
    ]);
  });

  it('builds the agenda from the listed venues only, and reads no event when there is none', async () => {
    const { services, from } = load({
      venues: { data: [venueRow], error: null },
      events: {
        data: [eventRow('e1', 'v1'), eventRow('e2', 'other'), eventRow('e3', null)],
        error: null,
      },
    });
    const agenda = await services.fetchAgenda('saint-brieuc');
    expect(agenda.map((e) => e.id)).toEqual(['e1']);
    expect(agenda[0]).toMatchObject({
      venueName: 'Le Chai',
      category: 'bar',
      info: 'Entrée libre',
    });

    const none = load({ venues: { data: [], error: null } });
    await expect(none.services.fetchAgenda('saint-brieuc')).resolves.toEqual([]);
    expect(none.from).not.toHaveBeenCalledWith('events');
    expect(from).toHaveBeenCalledWith('events');
  });

  it('gives a missing or unpublished venue as null', async () => {
    const { services } = load({ venues: { data: null, error: null } });
    await expect(services.fetchVenueSheet('v1')).resolves.toBeNull();
  });

  it('reads a venue sheet with its upcoming events and valid offers', async () => {
    const { services, built } = load({
      venues: { data: venueRow, error: null },
      events: { data: [eventRow('e1', 'v1')], error: null },
      offers: {
        data: [
          {
            id: 'o1',
            venue_id: 'v1',
            title: 'Entrée offerte',
            description: '',
            valid_until: '2030-12-31T22:00:00Z',
            kind: 'event',
            event_id: 'e1',
            is_published: true,
          },
        ],
        error: null,
      },
    });
    const sheet = await services.fetchVenueSheet('v1');
    expect(sheet!.events.map((e) => e.id)).toEqual(['e1']);
    expect(sheet!.offers[0]).toMatchObject({ kind: 'event', event_id: 'e1' });
    expect(sheet!.offers[0]).not.toHaveProperty('is_published');
    const gt = built.offers!.calls.find(([n]) => n === 'gt');
    expect(gt![1][0]).toBe('valid_until');
  });

  it('sets, replaces and clears one state per event through the function only', async () => {
    const { services, rpc, built } = load({}, { data: 'going', error: null });
    await expect(services.setEventInterest('e1', 'going')).resolves.toBe('going');
    expect(rpc).toHaveBeenCalledWith('set_event_interest', { p_event: 'e1', p_kind: 'going' });
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(services.setEventInterest('e1', null)).resolves.toBeNull();
    expect(rpc).toHaveBeenLastCalledWith('set_event_interest', { p_event: 'e1', p_kind: null });
    expect(built.event_interest).toBeUndefined();
  });

  it('lets the server’s refusal through', async () => {
    const { services } = load({}, { data: null, error: new Error('event is over') });
    await expect(services.setEventInterest('e1', 'going')).rejects.toThrow('event is over');
  });

  it('reads the user’s own states as a map by event', async () => {
    const { services, built } = load({
      event_interest: {
        data: [
          { event_id: 'e1', kind: 'going' },
          { event_id: 'e2', kind: 'interested' },
        ],
        error: null,
      },
    });
    await expect(services.fetchMyEventInterest()).resolves.toEqual({
      e1: 'going',
      e2: 'interested',
    });
    expect(built.event_interest!.calls.find(([n]) => n === 'eq')![1]).toEqual([
      'user_id',
      'user-1',
    ]);
  });
});
