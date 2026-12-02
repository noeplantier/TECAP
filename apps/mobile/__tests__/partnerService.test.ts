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
    (table: string) =>
      (built[table] ??= builder(tables[table] ?? { data: null, error: null })).proxy,
  );
  const rpc = jest.fn().mockResolvedValue(rpcResult ?? { data: null, error: null });
  const upload = jest.fn().mockResolvedValue({ data: { path: 'v1/x.jpg' }, error: null });
  const remove = jest.fn().mockResolvedValue({ data: [], error: null });
  jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled: true }));
  jest.doMock('../src/lib/supabase', () => ({
    supabase: {
      auth: {
        getSession: jest
          .fn()
          .mockResolvedValue({ data: { session: { user: { id: 'partner-1' } } }, error: null }),
      },
      from,
      rpc,
      storage: {
        from: () => ({
          upload,
          remove,
          getPublicUrl: (path: string) => ({
            data: { publicUrl: `https://cdn.test/venue-photos/${path}` },
          }),
        }),
      },
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const services = require('../src/services') as typeof import('../src/services');
  return { services, built, from, rpc, upload, remove };
}

describe('partner service', () => {
  it('reads the venue of the signed-in partner through its membership, and null for others', async () => {
    const { services } = load({
      venue_members: { data: { venue_id: 'v1' }, error: null },
      venues: { data: { id: 'v1', name: 'Le Chai' }, error: null },
    });
    await expect(services.fetchMyVenue()).resolves.toMatchObject({ name: 'Le Chai' });
    const none = load({ venue_members: { data: null, error: null } });
    await expect(none.services.fetchMyVenue()).resolves.toBeNull();
    expect(none.from).not.toHaveBeenCalledWith('venues');
  });

  it('creates an event for the venue and lets the database set its name and city', async () => {
    const { services, built } = load({ events: { data: { id: 'e1' }, error: null } });
    await services.saveVenueEvent('v1', {
      name: 'Soirée',
      description: '',
      startsAt: '2026-12-12T20:00:00.000Z',
      endsAt: '2026-12-13T01:00:00.000Z',
      published: true,
    });
    const insert = built.events!.calls.find(([name]) => name === 'insert');
    expect(insert![1][0]).toMatchObject({ venue_id: 'v1', is_published: true, name: 'Soirée' });
  });

  it('scopes an update or a delete to the venue as well as the row', async () => {
    const { services, built } = load({ events: { data: { id: 'e1' }, error: null } });
    await services.saveVenueEvent('v1', {
      id: 'e1',
      name: 'Soirée',
      description: '',
      startsAt: 'a',
      endsAt: 'b',
      published: false,
    });
    expect(built.events!.calls.filter(([n]) => n === 'eq').map(([, a]) => a)).toEqual([
      ['id', 'e1'],
      ['venue_id', 'v1'],
    ]);
  });

  it('refuses a seventh photo, a huge image and a wrong format before any upload', async () => {
    const { services, upload } = load({});
    const full = { id: 'v1', photo_paths: Array.from({ length: 6 }, (_, i) => `v1/${i}.jpg`) };
    await expect(services.addVenuePhoto(full, { uri: 'file:///a.jpg' })).rejects.toThrow(
      /6 photos/,
    );
    const original = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => ({ size: 6 * 1024 * 1024, type: 'image/jpeg' }),
    }) as unknown as typeof fetch;
    await expect(
      services.addVenuePhoto({ id: 'v1', photo_paths: [] }, { uri: 'file:///a.jpg' }),
    ).rejects.toThrow(/5 Mo/);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => ({ size: 1000, type: 'image/gif' }),
    }) as unknown as typeof fetch;
    await expect(
      services.addVenuePhoto(
        { id: 'v1', photo_paths: [] },
        { uri: 'file:///a.gif', mimeType: 'image/gif' },
      ),
    ).rejects.toThrow(/JPG, PNG ou WebP/);
    global.fetch = original;
    expect(upload).not.toHaveBeenCalled();
  });

  it('removes the uploaded file when the venue could not be updated', async () => {
    const { services, remove, upload } = load({
      venues: { data: null, error: new Error('refused') },
    });
    const original = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => ({ size: 1000, type: 'image/jpeg' }),
    }) as unknown as typeof fetch;
    await expect(
      services.addVenuePhoto(
        { id: 'v1', photo_paths: [] },
        { uri: 'file:///a.jpg', mimeType: 'image/jpeg' },
      ),
    ).rejects.toThrow('refused');
    global.fetch = original;
    expect(upload).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('parses the partner feed and ignores malformed entries', async () => {
    const { services, rpc } = load(
      {},
      {
        data: {
          events: [
            {
              id: 'e1',
              name: 'Soirée salsa',
              description: 'd',
              startsAt: '2026-12-12T20:00:00Z',
              venueId: 'v1',
              venueName: 'Le Chai',
              promoted: true,
              photoPath: 'v1/a.jpg',
            },
            { name: 'sans id' },
          ],
          offers: [
            {
              id: 'o1',
              title: 'Cocktail offert',
              validUntil: '2026-12-31T22:00:00Z',
              venueId: 'v1',
              venueName: 'Le Chai',
              promoted: false,
            },
          ],
        },
        error: null,
      },
    );
    const feed = await services.fetchPartnerFeed('saint-brieuc');
    expect(rpc).toHaveBeenCalledWith('get_partner_feed', { p_city_slug: 'saint-brieuc' });
    expect(feed.events).toHaveLength(1);
    expect(feed.events[0]).toMatchObject({
      kind: 'event',
      title: 'Soirée salsa',
      promoted: true,
      photoUrl: 'https://cdn.test/venue-photos/v1/a.jpg',
    });
    expect(feed.offers[0]).toMatchObject({
      kind: 'offer',
      title: 'Cocktail offert',
      promoted: false,
      photoUrl: undefined,
    });
  });
});
