import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render } from '@testing-library/react-native';
import { FriendsScreen, CrewScreen, VenueDetailScreen } from '../src/screens/CommunityScreens';

const navigation = { navigate: jest.fn(), goBack: jest.fn() };

const clients: QueryClient[] = [];

function renderWithQueryClient(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('TÉCAP community flows', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    // Clear timers held by TanStack Query so Jest can exit.
    for (const client of clients.splice(0)) client.clear();
  });

  it('announces friends as coming soon instead of showing fake requests', () => {
    const screen = render(<FriendsScreen navigation={navigation} />);
    expect(screen.getByText('BIENTÔT DISPONIBLE')).toBeTruthy();
    expect(screen.queryByText('Accepter')).toBeNull();
    expect(screen.queryByText('Camille, 23')).toBeNull();
  });

  it('announces crews as coming soon and links to the evening map', () => {
    const screen = render(<CrewScreen navigation={navigation} />);
    expect(screen.getByText('BIENTÔT DISPONIBLE')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Ex. Apéro entre Rennais·es')).toBeNull();
    fireEvent.press(screen.getByText('Ouvrir la carte du soir'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'OutingsTab',
      params: { screen: 'Map' },
    });
  });

  it('opens the status composer with the venue prefilled from the place card', () => {
    const screen = renderWithQueryClient(
      <VenueDetailScreen
        navigation={navigation}
        route={{ params: { venue: 'L’Apsara', count: 124 } }}
      />,
    );
    expect(screen.getByText('124')).toBeTruthy();
    fireEvent.press(screen.getByText('J’y vais · publier mon statut'));
    expect(navigation.navigate).toHaveBeenCalledWith('EveningStatus', { venue: 'L’Apsara' });
  });
});
