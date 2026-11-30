import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { EveningStatusScreen } from '../src/screens/EveningStatusScreen';
import { useAppStore } from '../src/state/useAppStore';

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
function renderScreen(params?: { venue?: string }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <EveningStatusScreen navigation={navigation} route={{ params }} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.getState().resetDemo();
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('EveningStatusScreen (demo)', () => {
  it('has a dominant question and no "nothing planned" option', () => {
    renderScreen();
    expect(screen.getByText('T’as quoi de prévu ce soir ?')).toBeTruthy();
    expect(screen.queryByText('Rien de prévu')).toBeNull();
    expect(screen.getByText('Verre / bar')).toBeTruthy();
  });

  it('publishes an ephemeral status without a place unless one is chosen', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Concert'));
    fireEvent.press(screen.getByText('Publier mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus).toBeDefined());
    const status = useAppStore.getState().outingStatus!;
    expect(status).toMatchObject({ activityType: 'Concert', venue: undefined });
    const minutes = (status.expiresAt - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(118);
    expect(minutes).toBeLessThanOrEqual(120);
    expect(await screen.findByText(/Statut publié · visible jusqu’à \d{2}:\d{2}/)).toBeTruthy();
  });

  it('shares the place only when chosen, and lets the person drop it', async () => {
    renderScreen({ venue: 'Place du Chai' });
    expect(screen.getByDisplayValue('Place du Chai')).toBeTruthy();
    fireEvent.press(screen.getByText('Ne pas partager de lieu'));
    fireEvent.press(screen.getByText('Publier mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus).toBeDefined());
    expect(useAppStore.getState().outingStatus!.venue).toBeUndefined();
  });

  it('offers only durations within 12 hours and shows when the status disappears', () => {
    renderScreen();
    for (const label of ['30 min', '1 h', '2 h', '4 h', '8 h'])
      expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText('24 h')).toBeNull();
    expect(screen.getByText(/Disparaît à \d{2}:\d{2}/)).toBeTruthy();
  });

  it('edits and removes the status', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Publier mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus).toBeDefined());
    expect(await screen.findByTestId('current-status')).toBeTruthy();
    fireEvent.press(screen.getByText('Club'));
    fireEvent.press(screen.getByText('Mettre à jour mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus!.activityType).toBe('Club'));
    fireEvent.press(screen.getByText('Retirer mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus).toBeUndefined());
    expect(await screen.findByText(/Statut retiré/)).toBeTruthy();
  });
});
