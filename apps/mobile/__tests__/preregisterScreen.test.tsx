import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ConfirmEmailScreen } from '../src/screens/ConfirmEmailScreen';
import { PreregisterScreen } from '../src/screens/PreregisterScreen';

const mockScan = jest.fn();
const mockRegister = jest.fn();
const mockConfirm = jest.fn();

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  recordQrScan: (...a: unknown[]) => mockScan(...a),
  registerPreregistration: (...a: unknown[]) => mockRegister(...a),
  confirmPreregistration: (...a: unknown[]) => mockConfirm(...a),
}));

const CODE = 'a1b2c3d4e5f6';
const scanned = {
  valid: true,
  venueName: 'Le Chai',
  citySlug: 'saint-brieuc',
  cityName: 'Saint-Brieuc',
};
const clients: QueryClient[] = [];
function renderIn(node: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
const renderPage = (code: string | null = CODE) =>
  renderIn(
    <PreregisterScreen
      navigation={{ navigate: jest.fn(), goBack: jest.fn() }}
      route={{ params: code === null ? undefined : { code } }}
    />,
  );
const fill = () => {
  fireEvent.changeText(screen.getByLabelText('Ton prénom'), 'Léa');
  fireEvent.changeText(screen.getByLabelText('Ton âge'), '24');
  fireEvent.changeText(screen.getByLabelText('Ton email'), 'lea@example.test');
};
const accept = () => fireEvent.press(screen.getByTestId('consent-terms'));

beforeEach(() => {
  jest.clearAllMocks();
  mockScan.mockResolvedValue(scanned);
  mockRegister.mockResolvedValue('created');
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('QR landing (backend)', () => {
  it('records the scan once with the code, then names the venue and the city', async () => {
    renderPage();
    expect(await screen.findByText('Le Chai')).toBeTruthy();
    expect(screen.getByText(/Saint-Brieuc · rejoins/)).toBeTruthy();
    expect(screen.getByLabelText('Étape 2 sur 3 : Inscris-toi')).toBeTruthy();
    expect(mockScan).toHaveBeenCalledTimes(1);
    expect(mockScan).toHaveBeenCalledWith(CODE, expect.stringMatching(/^[0-9a-f]{24}$/));
    expect(screen.queryByTestId('demo-notice')).toBeNull();
  });

  it('says so when the code is no longer active, and still lets the person sign up', async () => {
    mockScan.mockResolvedValue({ valid: false });
    renderPage();
    expect(await screen.findByText('Ce QR code n’est plus actif')).toBeTruthy();
    expect(screen.queryByLabelText('Ton prénom')).toBeNull();
    fireEvent.press(screen.getByText('Me préinscrire'));
    expect(screen.getByLabelText('Ton prénom')).toBeTruthy();
    fill();
    accept();
    fireEvent.press(screen.getByTestId('submit'));
    await waitFor(() => expect(mockRegister).toHaveBeenCalled());
    // The venue is not credited: the code was not valid.
    expect(mockRegister.mock.calls[0]![0].code).toBeUndefined();
  });

  it('shows a retryable error instead of a blank page when the scan cannot be recorded', async () => {
    mockScan.mockRejectedValueOnce(new TypeError('Network request failed'));
    renderPage();
    expect(await screen.findByText('QR code illisible pour le moment')).toBeTruthy();
    fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByText('Le Chai')).toBeTruthy();
  });

  it('does not call the server for a link that cannot be a printed code', async () => {
    renderPage('zzz');
    expect(await screen.findByText('Ce lien n’est pas un QR TÉCAP')).toBeTruthy();
    expect(mockScan).not.toHaveBeenCalled();
  });

  it('is a plain sign-up without a code: zone choice, no scan, no source', async () => {
    renderPage(null);
    expect(screen.getByLabelText('Étape 1 sur 2 : Inscris-toi')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Guingamp' }));
    fill();
    accept();
    fireEvent.press(screen.getByTestId('submit'));
    await waitFor(() => expect(mockRegister).toHaveBeenCalled());
    expect(mockScan).not.toHaveBeenCalled();
    expect(mockRegister.mock.calls[0]![0]).toMatchObject({ citySlug: 'guingamp', code: undefined });
  });
});

describe('form (backend)', () => {
  it('shows every missing field with a clear message and sends nothing', async () => {
    renderPage();
    await screen.findByText('Le Chai');
    fireEvent.press(screen.getByTestId('submit'));
    expect(screen.getByText('Dis-nous ton prénom.')).toBeTruthy();
    expect(screen.getByText('Indique ton âge.')).toBeTruthy();
    expect(screen.getByText('Entre ton adresse email.')).toBeTruthy();
    expect(screen.getByText(/accepter les conditions/)).toBeTruthy();
    expect(screen.getByText('Il reste 4 champs à corriger.')).toBeTruthy();
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it('refuses under 18 on the screen, then follows the fix as the person types', async () => {
    renderPage();
    await screen.findByText('Le Chai');
    fill();
    accept();
    fireEvent.changeText(screen.getByLabelText('Ton âge'), '17');
    fireEvent.press(screen.getByTestId('submit'));
    expect(screen.getByText('TÉCAP est réservé aux personnes de 18 ans et plus.')).toBeTruthy();
    expect(mockRegister).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText('Ton âge'), '18');
    expect(screen.queryByText(/réservé aux personnes de 18 ans/)).toBeNull();
  });

  it('starts with every consent unticked, and keeps the optional ones out of the required path', async () => {
    renderPage();
    await screen.findByText('Le Chai');
    for (const id of ['consent-terms', 'consent-launch']) {
      expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ checked: false });
    }
    fireEvent.press(screen.getByText(/Téléphone et autres préférences/));
    expect(screen.getByTestId('consent-partners').props.accessibilityState).toMatchObject({
      checked: false,
    });
    // No phone, no SMS consent to give.
    expect(screen.queryByTestId('consent-sms')).toBeNull();
    fill();
    accept();
    fireEvent.press(screen.getByTestId('submit'));
    await waitFor(() => expect(mockRegister).toHaveBeenCalled());
    expect(mockRegister.mock.calls[0]![0]).toMatchObject({
      consentTerms: true,
      consentLaunch: false,
      consentSms: false,
      consentPartners: false,
    });
  });

  it('offers the SMS consent only once a number is given, with the STOP mention, and sends each consent apart', async () => {
    renderPage();
    await screen.findByText('Le Chai');
    fill();
    accept();
    fireEvent.press(screen.getByTestId('consent-launch'));
    fireEvent.press(screen.getByText(/Téléphone et autres préférences/));
    fireEvent.changeText(screen.getByLabelText('Ton téléphone'), '06 12 34 56 78');
    expect(screen.getByText(/Réponds STOP/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('consent-sms'));
    fireEvent.press(screen.getByTestId('submit'));
    await waitFor(() => expect(mockRegister).toHaveBeenCalled());
    expect(mockRegister.mock.calls[0]![0]).toMatchObject({
      firstName: 'Léa',
      age: 24,
      email: 'lea@example.test',
      citySlug: 'saint-brieuc',
      phone: '06 12 34 56 78',
      code: CODE,
      consentTerms: true,
      consentLaunch: true,
      consentSms: true,
      consentPartners: false,
      website: '',
    });
  });

  it('takes the SMS consent away when the number is cleared, so it cannot be sent without one', async () => {
    renderPage();
    await screen.findByText('Le Chai');
    fill();
    accept();
    fireEvent.press(screen.getByText(/Téléphone et autres préférences/));
    fireEvent.changeText(screen.getByLabelText('Ton téléphone'), '0612345678');
    fireEvent.press(screen.getByTestId('consent-sms'));
    fireEvent.changeText(screen.getByLabelText('Ton téléphone'), '');
    expect(screen.queryByTestId('consent-sms')).toBeNull();
    fireEvent.press(screen.getByTestId('submit'));
    await waitFor(() => expect(mockRegister).toHaveBeenCalled());
    expect(mockRegister.mock.calls[0]![0]).toMatchObject({ consentSms: false, phone: undefined });
  });

  it('passes the honeypot to the server when a robot fills it', async () => {
    renderPage();
    await screen.findByText('Le Chai');
    fill();
    accept();
    fireEvent.changeText(screen.getByTestId('website-trap', { hidden: true }), 'http://spam.test');
    fireEvent.press(screen.getByTestId('submit'));
    await waitFor(() => expect(mockRegister).toHaveBeenCalled());
    expect(mockRegister.mock.calls[0]![0].website).toBe('http://spam.test');
  });
});

describe('outcomes (backend)', () => {
  it('says the sign-up is saved but not validated, and that no e-mail has gone out (simulated)', async () => {
    renderPage();
    await screen.findByText('Le Chai');
    fill();
    accept();
    fireEvent.press(screen.getByTestId('submit'));
    expect(await screen.findByTestId('done-created')).toBeTruthy();
    expect(screen.getByLabelText('Étape 3 sur 3 : Rejoins')).toBeTruthy();
    expect(screen.getByText(/ne compte qu’une fois ton adresse email confirmée/)).toBeTruthy();
    expect(screen.getByText('Email : mode simulé')).toBeTruthy();
    expect(screen.getByText(/aucun email de confirmation n’a été envoyé/)).toBeTruthy();
    expect(screen.getByText(/Merci d’avoir scanné chez Le Chai/)).toBeTruthy();
  });

  it('tells a returning person they are already in, without showing any data', async () => {
    mockRegister.mockResolvedValue('already_registered');
    renderPage();
    await screen.findByText('Le Chai');
    fill();
    accept();
    fireEvent.press(screen.getByTestId('submit'));
    expect(await screen.findByTestId('done-already')).toBeTruthy();
    expect(screen.getByText('Tu es déjà préinscrit·e')).toBeTruthy();
    expect(screen.queryByText(/lea@example\.test/)).toBeNull();
    expect(screen.queryByText('Email : mode simulé')).toBeNull();
  });

  it('keeps what was typed when the network is rate limited or fails, so it can be sent again', async () => {
    mockRegister.mockResolvedValueOnce('rate_limited');
    renderPage();
    await screen.findByText('Le Chai');
    fill();
    accept();
    fireEvent.press(screen.getByTestId('submit'));
    expect(await screen.findByText(/Beaucoup d’inscriptions viennent d’arriver/)).toBeTruthy();
    expect(screen.getByLabelText('Ton prénom').props.value).toBe('Léa');

    mockRegister.mockRejectedValueOnce(new TypeError('Network request failed'));
    fireEvent.press(screen.getByTestId('submit'));
    expect(await screen.findByText(/Connexion impossible/)).toBeTruthy();
    expect(screen.getByLabelText('Ton email').props.value).toBe('lea@example.test');

    fireEvent.press(screen.getByTestId('submit'));
    expect(await screen.findByTestId('done-created')).toBeTruthy();
    expect(mockRegister).toHaveBeenCalledTimes(3);
  });
});

describe('confirmation page (backend)', () => {
  const page = (token = 'tok-123') =>
    renderIn(
      <ConfirmEmailScreen navigation={{ navigate: jest.fn() }} route={{ params: { token } }} />,
    );

  it('does not use the token when the page opens, only when the person presses', async () => {
    mockConfirm.mockResolvedValue('confirmed');
    page();
    expect(mockConfirm).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('confirm-button'));
    expect(await screen.findByTestId('confirm-done')).toBeTruthy();
    expect(mockConfirm).toHaveBeenCalledWith('tok-123');
  });

  it('explains an expired or already used link', async () => {
    mockConfirm.mockResolvedValueOnce('expired');
    page();
    fireEvent.press(screen.getByTestId('confirm-button'));
    expect(await screen.findByTestId('confirm-expired')).toBeTruthy();
    screen.unmount();

    mockConfirm.mockResolvedValueOnce('invalid');
    page();
    fireEvent.press(screen.getByTestId('confirm-button'));
    expect(await screen.findByTestId('confirm-invalid')).toBeTruthy();
  });

  it('shows the invalid state at once when the link has no token', () => {
    page('');
    expect(screen.getByTestId('confirm-invalid')).toBeTruthy();
  });
});
