import 'react-native-gesture-handler/jestSetup';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { MatchScreen } from '../src/screens/MatchScreen';

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

function renderMatch(params: Record<string, string>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <MatchScreen navigation={navigation} route={{ params }} />
    </QueryClientProvider>,
  );
}

describe('MatchScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('opens the real conversation in one tap', () => {
    renderMatch({ matchId: 'match-123', profileId: 'p1', profileName: 'Léa' });
    expect(screen.getByText('C’est un match !')).toBeTruthy();
    fireEvent.press(screen.getByText('Envoyer un message'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'MessagesTab',
      params: { screen: 'Conversation', params: { matchId: 'match-123' } },
    });
  });

  it('goes back to the people without sending anything', () => {
    renderMatch({ matchId: 'match-123', profileName: 'Léa' });
    fireEvent.press(screen.getByText('Voir d’autres profils'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'OutingsTab',
      params: { screen: 'OutingsHome' },
    });
  });

  it('keeps the back button reachable for assistive technology', () => {
    renderMatch({ matchId: 'match-123', profileName: 'Léa' });
    fireEvent.press(screen.getByLabelText('Retour'));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});

describe('MatchScreen — no invented plan', () => {
  it('shows the plan only when one was really shared', () => {
    renderMatch({ matchId: 'm1', profileName: 'Léa', status: 'Concert', venue: 'La Passerelle' });
    expect(screen.getByTestId('match-plan')).toBeTruthy();
    expect(screen.getByText('Concert · La Passerelle')).toBeTruthy();
    expect(screen.queryByText(/Vous sortez tous les deux/)).toBeNull();
  });
});
