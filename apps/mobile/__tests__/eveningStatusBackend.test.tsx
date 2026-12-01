import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { EveningStatusScreen } from '../src/screens/EveningStatusScreen';

const mockServices = {
  fetchOwnStatus: jest.fn(),
  publishStatus: jest.fn(),
  removeStatus: jest.fn(),
};

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchOwnStatus: (...a: unknown[]) => mockServices.fetchOwnStatus(...a),
  publishStatus: (...a: unknown[]) => mockServices.publishStatus(...a),
  removeStatus: (...a: unknown[]) => mockServices.removeStatus(...a),
  fetchLaunchAreas: () => Promise.resolve([]),
  fetchPointsOfInterest: () => Promise.resolve([]),
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <EveningStatusScreen navigation={navigation} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  mockServices.fetchOwnStatus.mockResolvedValue(null);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('EveningStatusScreen (backend)', () => {
  it('publishes through the server with the chosen duration and no place by default', async () => {
    mockServices.publishStatus.mockResolvedValue(undefined);
    renderScreen();
    fireEvent.press(await screen.findByTestId('status-duration'));
    fireEvent.press(screen.getByTestId('status-duration-option-240'));
    fireEvent.press(screen.getByText('Publier mon statut'));
    await waitFor(() => expect(mockServices.publishStatus).toHaveBeenCalledTimes(1));
    expect(mockServices.publishStatus).toHaveBeenCalledWith({
      activityType: 'Verre / bar',
      city: 'Saint-Brieuc',
      venue: undefined,
      durationMinutes: 240,
    });
    expect(await screen.findByText(/Statut publié/)).toBeTruthy();
  });

  it('never claims success when the server refused, and says nothing was saved', async () => {
    mockServices.publishStatus.mockRejectedValue(new TypeError('Network request failed'));
    renderScreen();
    fireEvent.press(await screen.findByText('Publier mon statut'));
    expect(await screen.findByText(/Connexion impossible/)).toBeTruthy();
    expect(screen.getByText(/n’a pas été enregistré/)).toBeTruthy();
    expect(screen.queryByText(/Statut publié/)).toBeNull();
  });

  it('shows the current server status and says it is still visible when removal fails', async () => {
    mockServices.fetchOwnStatus.mockResolvedValue({
      user_id: 'me',
      city: 'Saint-Brieuc',
      status_type: 'bar',
      venue: 'Le Chai',
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    mockServices.removeStatus.mockRejectedValue(new TypeError('Network request failed'));
    renderScreen();
    expect(await screen.findByTestId('current-status')).toBeTruthy();
    expect(screen.getByText(/Verre \/ bar · Le Chai/)).toBeTruthy();
    fireEvent.press(screen.getByText('Retirer mon statut'));
    expect(await screen.findByText(/Ton statut est toujours visible/)).toBeTruthy();
  });
});
