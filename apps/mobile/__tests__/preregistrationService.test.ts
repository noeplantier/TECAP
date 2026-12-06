import {
  confirmPreregistration,
  recordQrScan,
  registerPreregistration,
} from '../src/services/preregistration';

const mockRpc = jest.fn();
jest.mock('../src/services/client', () => ({
  db: () => ({ rpc: (...a: unknown[]) => mockRpc(...a) }),
}));

beforeEach(() => mockRpc.mockReset());

const input = {
  firstName: 'Léa',
  age: 24,
  email: 'lea@example.test',
  citySlug: 'saint-brieuc',
  consentTerms: true,
  consentLaunch: false,
  consentSms: false,
  consentPartners: false,
};

describe('recordQrScan', () => {
  it('sends the code and the tab value, and reads the venue back', async () => {
    mockRpc.mockResolvedValue({
      data: {
        valid: true,
        venueName: 'Le Chai',
        citySlug: 'saint-brieuc',
        cityName: 'Saint-Brieuc',
      },
      error: null,
    });
    await expect(recordQrScan('a1b2c3d4e5f6', 'tab-1')).resolves.toEqual({
      valid: true,
      venueName: 'Le Chai',
      citySlug: 'saint-brieuc',
      cityName: 'Saint-Brieuc',
    });
    expect(mockRpc).toHaveBeenCalledWith('record_qr_scan', {
      p_code: 'a1b2c3d4e5f6',
      p_visit: 'tab-1',
    });
  });

  it('reports a code that is not active', async () => {
    mockRpc.mockResolvedValue({ data: { valid: false }, error: null });
    await expect(recordQrScan('a1b2c3d4e5f6', 'tab-1')).resolves.toEqual({ valid: false });
  });

  it('throws what the server says, and rejects an answer it cannot read', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'nope' } });
    await expect(recordQrScan('a1b2c3d4e5f6', 'x')).rejects.toMatchObject({ code: '42501' });
    mockRpc.mockResolvedValue({ data: 'oops', error: null });
    await expect(recordQrScan('a1b2c3d4e5f6', 'x')).rejects.toThrow(/invalide/);
  });
});

describe('registerPreregistration', () => {
  it('maps the form to the function arguments, with the source and the separate consents', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'created' }, error: null });
    await expect(
      registerPreregistration({
        ...input,
        consentLaunch: true,
        consentSms: true,
        phone: '0612345678',
        code: 'a1b2c3d4e5f6',
        website: '',
      }),
    ).resolves.toBe('created');
    expect(mockRpc).toHaveBeenCalledWith('register_preregistration', {
      p_first_name: 'Léa',
      p_age: 24,
      p_email: 'lea@example.test',
      p_city_slug: 'saint-brieuc',
      p_consent_terms: true,
      p_consent_launch: true,
      p_consent_sms: true,
      p_consent_partners: false,
      p_phone: '0612345678',
      p_code: 'a1b2c3d4e5f6',
      p_website: undefined,
    });
  });

  it.each(['created', 'already_registered', 'rate_limited'] as const)(
    'returns %s',
    async (status) => {
      mockRpc.mockResolvedValue({ data: { status }, error: null });
      await expect(registerPreregistration(input)).resolves.toBe(status);
    },
  );

  it('rejects a status it does not know instead of guessing', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'maybe' }, error: null });
    await expect(registerPreregistration(input)).rejects.toThrow(/invalide/);
  });
});

describe('confirmPreregistration', () => {
  it.each(['confirmed', 'invalid', 'expired'] as const)('returns %s', async (status) => {
    mockRpc.mockResolvedValue({ data: { status }, error: null });
    await expect(confirmPreregistration('tok')).resolves.toBe(status);
    expect(mockRpc).toHaveBeenCalledWith('confirm_preregistration', { p_token: 'tok' });
  });
});
