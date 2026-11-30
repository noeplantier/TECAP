export {};

function load() {
  jest.resetModules();
  const rpc = jest.fn();
  const upsert = jest.fn().mockResolvedValue({ error: null });
  const profileUpdate = { eq: jest.fn().mockResolvedValue({ error: null }) };
  jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled: true }));
  jest.doMock('../src/lib/supabase', () => ({
    supabase: {
      auth: {
        getSession: jest
          .fn()
          .mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null }),
      },
      rpc,
      storage: {
        from: () => ({ createSignedUrls: jest.fn().mockResolvedValue({ data: [], error: null }) }),
      },
      from: (table: string) =>
        table === 'user_location_private' ? { upsert } : { update: () => profileUpdate },
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after doMock on purpose.
  const services = require('../src/services') as typeof import('../src/services');
  return { services, rpc, upsert };
}

const candidate = (overrides: Record<string, unknown> = {}) => ({
  profile_id: 'p1',
  first_name: 'Léa',
  age: 27,
  city: 'Saint-Brieuc',
  city_slug: 'saint-brieuc',
  bio: 'bio',
  avatar_path: null,
  gender: null,
  seeking: null,
  score: 80,
  score_reason: 'Dans ta ville',
  status_type: null,
  venue: null,
  status_expires_at: null,
  cursor_updated_at: '2026-11-29T10:00:00Z',
  distance_band: 'moins de 5 km',
  ...overrides,
});

describe('discovery service', () => {
  it('passes only the filters it was given and shows the coarse distance band', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({ data: [candidate()], error: null });
    const [profile] = await services.fetchDiscoverProfiles({ minAge: 25, maxDistanceKm: 10 });
    expect(rpc).toHaveBeenCalledWith('get_discover_candidates', {
      p_city_slug: undefined,
      p_limit: 20,
      p_min_age: 25,
      p_max_age: undefined,
      p_max_distance_km: 10,
    });
    expect(profile!.distance).toBe('moins de 5 km');
    expect(profile!.photo).toBe('');
  });

  it('never requests a third-party placeholder for people without a photo', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({ data: [candidate({ distance_band: null })], error: null });
    const [profile] = await services.fetchDiscoverProfiles();
    expect(profile!.photo).toBe('');
    expect(profile!.gallery).toEqual([]);
    expect(profile!.distance).toBe('À Saint-Brieuc');
  });

  it('surfaces a server failure instead of returning an empty deck', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({ data: null, error: new TypeError('Network request failed') });
    await expect(services.fetchDiscoverProfiles()).rejects.toBeInstanceOf(TypeError);
  });

  it('reads the like quota from the server', async () => {
    const { services, rpc } = load();
    rpc.mockResolvedValue({
      data: { premium: false, limit: 25, used: 25, remaining: 0, resetsAt: '2026-11-30T09:00:00Z' },
      error: null,
    });
    await expect(services.fetchLikeQuota()).resolves.toEqual({
      premium: false,
      limit: 25,
      used: 25,
      remaining: 0,
      resetsAt: '2026-11-30T09:00:00Z',
    });
    rpc.mockResolvedValue({
      data: { premium: true, limit: null, used: 40, remaining: null, resetsAt: null },
      error: null,
    });
    await expect(services.fetchLikeQuota()).resolves.toMatchObject({
      premium: true,
      remaining: null,
    });
  });

  it('stores a shared position with an expiry, 24 hours by default', async () => {
    const { services, upsert } = load();
    await services.savePrivateLocation({ latitude: 48.51, longitude: -2.77, accuracyM: 1000 });
    const row = upsert.mock.calls[0]![0] as { expires_at: string; consented_at: string };
    const hours = (Date.parse(row.expires_at) - Date.parse(row.consented_at)) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThan(24.1);
  });
});
