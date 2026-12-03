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

function chooseOption(dropdown: string, value: string) {
  fireEvent.press(screen.getByTestId(dropdown));
  fireEvent.press(screen.getByTestId(`${dropdown}-option-${value}`));
}

describe('EveningStatusScreen — ideas for the chosen plan', () => {
  it('suggests existing places of the plan, and picking one fills the venue without publishing', async () => {
    renderScreen();
    expect(screen.getByText('Idées pour ton plan')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pick-poi-poi-velvet-bar'));
    expect(screen.getByText('Lieu choisi ✓')).toBeTruthy();
    expect(useAppStore.getState().outingStatus).toBeUndefined();
    fireEvent.press(screen.getByText('Publier mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus?.venue).toBe('Le Velvet Bar'));
  });

  it('follows the plan, and says so when nothing matches', () => {
    renderScreen();
    chooseOption('status-plan', 'Restaurant');
    expect(screen.getByTestId('suggestion-poi-poi-verriere')).toBeTruthy();
    expect(screen.queryByTestId('suggestion-poi-poi-velvet-bar')).toBeNull();
    chooseOption('status-plan', 'Match');
    expect(screen.getByTestId('suggestions-empty')).toBeTruthy();
  });
});

describe('EveningStatusScreen (demo)', () => {
  it('has a dominant question and no "nothing planned" option', () => {
    renderScreen();
    expect(screen.getByText('T’as quoi de prévu ce soir ?')).toBeTruthy();
    expect(screen.queryByText('Rien de prévu')).toBeNull();
    expect(screen.getByText('Verre / bar')).toBeTruthy();
    expect(screen.getByTestId('status-plan')).toBeTruthy();
  });

  it('opens the plan dropdown, marks the selection and closes after a choice', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('status-plan'));
    expect(screen.getByTestId('status-plan-option-Concert')).toBeTruthy();
    expect(
      screen.getByTestId('status-plan-option-Verre / bar').props.accessibilityState,
    ).toMatchObject({
      selected: true,
    });
    fireEvent.press(screen.getByTestId('status-plan-option-Concert'));
    expect(screen.queryByTestId('status-plan-option-Club')).toBeNull();
    expect(screen.getByText('Concert')).toBeTruthy();
  });

  it('publishes an ephemeral status without a place unless one is chosen', async () => {
    renderScreen();
    chooseOption('status-plan', 'Concert');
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
    expect(screen.getByText('Place du Chai')).toBeTruthy();
    chooseOption('status-venue', 'none');
    expect(screen.getByText('Aucun lieu partagé')).toBeTruthy();
    fireEvent.press(screen.getByText('Publier mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus).toBeDefined());
    expect(useAppStore.getState().outingStatus!.venue).toBeUndefined();
  });

  it('offers only durations within 12 hours and shows when the status disappears', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('status-duration'));
    for (const label of ['30 min', '1 h', '2 h', '4 h', '8 h'])
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    expect(screen.queryByText('24 h')).toBeNull();
    fireEvent.press(screen.getByLabelText('Fermer'));
    expect(screen.getByText(/Disparaît à \d{2}:\d{2}/)).toBeTruthy();
  });

  it('edits and removes the status', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Publier mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus).toBeDefined());
    expect(await screen.findByTestId('current-status')).toBeTruthy();
    chooseOption('status-plan', 'Club');
    fireEvent.press(screen.getByText('Mettre à jour mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus!.activityType).toBe('Club'));
    fireEvent.press(screen.getByText('Retirer mon statut'));
    await waitFor(() => expect(useAppStore.getState().outingStatus).toBeUndefined());
    expect(await screen.findByText(/Statut retiré/)).toBeTruthy();
  });
});
