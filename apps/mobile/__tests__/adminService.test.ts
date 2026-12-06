import {
  anonymizePreregistration,
  createAdminVenue,
  fetchAdminVenueRecords,
  fetchGlobalCounter,
  fetchMyVenueStats,
  fetchVenueRanking,
  PartialVenueSaveError,
  updateAdminVenue,
  type AdminVenueInput,
} from '../src/services/admin';

const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('../src/services/client', () => ({
  db: () => ({
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: (...a: unknown[]) => mockFrom(...a),
  }),
}));

beforeEach(() => {
  mockRpc.mockReset();
  mockFrom.mockReset();
});

const input: AdminVenueInput = {
  name: '  Le Chai ',
  citySlug: 'saint-brieuc',
  plan: 'launch',
  isPublished: false,
  status: 'active',
  contactName: ' Marie ',
  contactEmail: ' marie@example.test ',
  contactPhone: '',
};

describe('figures', () => {
  const rawRow = {
    venue_id: 'v1',
    venue_name: 'Le Chai',
    city_slug: 'guingamp',
    scans: '12',
    registrations: 3,
    validated: '2',
    conversion: '0.1667',
  };
  it('maps the ranking to numbers and passes the filters', async () => {
    mockRpc.mockResolvedValue({ data: [rawRow], error: null });
    const rows = await fetchVenueRanking({ from: '2026-12-01T00:00:00Z', citySlug: 'guingamp' });
    expect(mockRpc).toHaveBeenCalledWith('admin_venue_ranking', {
      p_from: '2026-12-01T00:00:00Z',
      p_to: undefined,
      p_city_slug: 'guingamp',
    });
    expect(rows).toEqual([
      {
        venueId: 'v1',
        venueName: 'Le Chai',
        citySlug: 'guingamp',
        scans: 12,
        registrations: 3,
        validated: 2,
        conversion: 0.1667,
      },
    ]);
  });
  it('keeps a missing conversion as null and reads the partner stats', async () => {
    mockRpc.mockResolvedValue({ data: [{ ...rawRow, conversion: null }], error: null });
    const rows = await fetchMyVenueStats({});
    expect(mockRpc).toHaveBeenCalledWith('get_my_venue_stats', {
      p_from: undefined,
      p_to: undefined,
    });
    expect(rows[0]?.conversion).toBeNull();
  });
  it('reads the global counter', async () => {
    mockRpc.mockResolvedValue({
      data: {
        scans: 5,
        registrations: 4,
        validated: 1,
        byCity: [{ city: 'guingamp', registrations: 4, validated: 1 }],
      },
      error: null,
    });
    await expect(fetchGlobalCounter()).resolves.toEqual({
      scans: 5,
      registrations: 4,
      validated: 1,
      byCity: [{ city: 'guingamp', registrations: 4, validated: 1 }],
    });
  });
  it('throws what the database says, for instance a refusal for a non-admin', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'admin only', code: '42501' } });
    await expect(fetchGlobalCounter()).rejects.toMatchObject({ code: '42501' });
    await expect(fetchVenueRanking({})).rejects.toMatchObject({ code: '42501' });
  });
});

describe('venues', () => {
  it('creates the venue, then its partnership details, trimmed', async () => {
    const upsert = jest.fn().mockResolvedValue({ error: null });
    const single = jest.fn().mockResolvedValue({ data: { id: 'v9' }, error: null });
    const insert = jest.fn(() => ({ select: () => ({ single }) }));
    mockFrom.mockImplementation((table: string) => (table === 'venues' ? { insert } : { upsert }));
    await expect(createAdminVenue(input)).resolves.toBe('v9');
    expect(insert).toHaveBeenCalledWith({
      name: 'Le Chai',
      city_slug: 'saint-brieuc',
      plan: 'launch',
      is_published: false,
    });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        venue_id: 'v9',
        status: 'active',
        contact_name: 'Marie',
        contact_email: 'marie@example.test',
        contact_phone: '',
      }),
      { onConflict: 'venue_id' },
    );
  });

  it('says so when the venue exists but its details were not saved', async () => {
    const single = jest.fn().mockResolvedValue({ data: { id: 'v9' }, error: null });
    mockFrom.mockImplementation((table: string) =>
      table === 'venues'
        ? { insert: () => ({ select: () => ({ single }) }) }
        : { upsert: () => Promise.resolve({ error: { message: 'boom' } }) },
    );
    await expect(createAdminVenue(input)).rejects.toBeInstanceOf(PartialVenueSaveError);
  });

  it('does not touch the partnership when the venue update fails', async () => {
    const upsert = jest.fn();
    mockFrom.mockImplementation((table: string) =>
      table === 'venues'
        ? { update: () => ({ eq: () => Promise.resolve({ error: { message: 'denied' } }) }) }
        : { upsert },
    );
    await expect(updateAdminVenue('v1', input)).rejects.toMatchObject({ message: 'denied' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('lists venues with their private details, prospect by default', async () => {
    mockFrom.mockImplementation((table: string) =>
      table === 'venues'
        ? {
            select: () => ({
              order: () =>
                Promise.resolve({
                  data: [
                    {
                      id: 'v1',
                      name: 'A',
                      city_slug: 'guingamp',
                      slug: 'a',
                      plan: null,
                      is_published: true,
                    },
                    {
                      id: 'v2',
                      name: 'B',
                      city_slug: 'guingamp',
                      slug: 'b',
                      plan: 'premium',
                      is_published: false,
                    },
                  ],
                  error: null,
                }),
            }),
          }
        : {
            select: () =>
              Promise.resolve({
                data: [
                  {
                    venue_id: 'v2',
                    status: 'active',
                    contact_name: 'M',
                    contact_email: 'm@x.test',
                    contact_phone: '',
                  },
                ],
                error: null,
              }),
          },
    );
    const records = await fetchAdminVenueRecords();
    expect(records[0]).toMatchObject({ id: 'v1', status: 'prospect', contactEmail: '' });
    expect(records[1]).toMatchObject({ id: 'v2', status: 'active', contactEmail: 'm@x.test' });
  });
});

describe('erasure on request', () => {
  it('sends the trimmed address and returns whether something was erased', async () => {
    mockRpc.mockResolvedValueOnce({ data: true, error: null });
    await expect(anonymizePreregistration(' lea@example.test ')).resolves.toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('admin_anonymize_preregistration', {
      p_email: 'lea@example.test',
    });
    mockRpc.mockResolvedValueOnce({ data: false, error: null });
    await expect(anonymizePreregistration('x@example.test')).resolves.toBe(false);
  });
});
