import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { ZoneWaitlistScreen } from '../src/screens/CommunityScreens';

const mockFetch = jest.fn();
const mockJoin = jest.fn();

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchZoneWaitlistStatus: (...a: unknown[]) => mockFetch(...a),
  joinZoneWaitlist: (...a: unknown[]) => mockJoin(...a),
}));

const status = (slug: string, count: number, open = false) => ({
  citySlug: slug,
  cityName: slug === 'guingamp' ? 'Guingamp' : 'Saint-Brieuc',
  count,
  threshold: 500,
  cityOpen: open,
});
const clients: QueryClient[] = [];
function renderWaitlist() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <ZoneWaitlistScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />
    </QueryClientProvider>,
  );
}
const fillForm = () => {
  fireEvent.changeText(screen.getByLabelText('Ton prénom'), 'Léa');
  fireEvent.changeText(screen.getByLabelText('Ton âge'), '25');
  fireEvent.changeText(screen.getByLabelText('Ton email'), 'lea@example.test');
  fireEvent.press(screen.getByRole('checkbox'));
};
beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
  jest.restoreAllMocks();
});

describe('ZoneWaitlistScreen (backend)', () => {
  it('shows the server counter of the chosen zone, never a sample number', async () => {
    mockFetch.mockImplementation(async (slug: string) =>
      slug === 'guingamp' ? status('guingamp', 211) : status('saint-brieuc', 530, true),
    );
    renderWaitlist();
    expect(await screen.findByText('SAINT-BRIEUC EST OUVERTE')).toBeTruthy();
    fireEvent.press(screen.getByText('Guingamp'));
    expect(screen.getByText('DÉBLOQUE TÉCAP À GUINGAMP')).toBeTruthy();
    expect(await screen.findByText(/289 préinscriptions avant le lancement/)).toBeTruthy();
    expect(screen.queryByText(/374/)).toBeNull();
    expect(screen.queryByText(/Aperçu démo/)).toBeNull();
  });

  it('says the counter is unavailable instead of inventing one', async () => {
    mockFetch.mockRejectedValue(new TypeError('Network request failed'));
    renderWaitlist();
    expect(await screen.findByText('Compteur indisponible')).toBeTruthy();
    expect(screen.queryByText('374')).toBeNull();
  });

  it('registers on the chosen zone and confirms only after the server answered', async () => {
    mockFetch.mockResolvedValue(status('guingamp', 211));
    mockJoin.mockResolvedValue(status('guingamp', 212));
    renderWaitlist();
    fireEvent.press(screen.getByText('Guingamp'));
    fillForm();
    fireEvent.press(screen.getByText('Je rejoins la liste ↗'));
    await waitFor(() =>
      expect(mockJoin).toHaveBeenCalledWith({
        citySlug: 'guingamp',
        firstName: 'Léa',
        age: 25,
        email: 'lea@example.test',
      }),
    );
    expect(await screen.findByText('Tu es sur la liste !')).toBeTruthy();
    expect(screen.getByText('GUINGAMP · #0212')).toBeTruthy();
  });

  it('does not say the person is on the list when the server refused', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockFetch.mockResolvedValue(status('saint-brieuc', 10));
    mockJoin.mockRejectedValue(new TypeError('Network request failed'));
    renderWaitlist();
    fillForm();
    fireEvent.press(screen.getByText('Je rejoins la liste ↗'));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Inscription impossible',
        expect.stringContaining('Connexion impossible'),
      ),
    );
    expect(screen.queryByText('Tu es sur la liste !')).toBeNull();
  });
});
