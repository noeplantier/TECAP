import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { VenueDetailScreen } from '../src/screens/CommunityScreens';
import { IncomingRequestScreen } from '../src/screens/IncomingRequestScreen';
import { useAppStore } from '../src/state/useAppStore';

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
function renderVenue(venue: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <VenueDetailScreen navigation={navigation} route={{ params: { venue, count: 3 } }} />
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

describe('VenueDetailScreen (demo)', () => {
  it('offers to publish a status at the venue, with the venue prefilled', () => {
    renderVenue('Port du Légué');
    fireEvent.press(screen.getByText('J’y vais · publier mon statut'));
    expect(navigation.navigate).toHaveBeenCalledWith('EveningStatus', { venue: 'Port du Légué' });
    expect(screen.getByTestId('venue-hero-photo')).toBeTruthy();
  });

  it('says so when the person is already there, and offers to edit instead', () => {
    useAppStore.setState({
      outingStatus: {
        activityType: 'Verre / bar',
        city: 'Saint-Brieuc',
        venue: 'port du légué',
        expiresAt: Date.now() + 3_600_000,
      },
    });
    renderVenue('Port du Légué');
    expect(screen.getByText('Tu y es déjà · modifier mon statut')).toBeTruthy();
    expect(screen.queryByText('J’y vais · publier mon statut')).toBeNull();
  });

  it('does not treat an expired status as being there', () => {
    useAppStore.setState({
      outingStatus: {
        activityType: 'Verre / bar',
        city: 'Saint-Brieuc',
        venue: 'Port du Légué',
        expiresAt: Date.now() - 1000,
      },
    });
    renderVenue('Port du Légué');
    expect(screen.getByText('J’y vais · publier mon statut')).toBeTruthy();
  });
});

describe('IncomingRequestScreen (demo)', () => {
  it('stays a labelled sample in demo mode', () => {
    render(<IncomingRequestScreen navigation={navigation} />);
    expect(screen.getByText(/Alex t’a envoyé/)).toBeTruthy();
  });
});
