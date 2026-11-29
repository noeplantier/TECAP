import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { VenueDetailScreen } from '../src/screens/CommunityScreens';
import { IncomingRequestScreen } from '../src/screens/IncomingRequestScreen';

const mockPois = jest.fn();

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchPointsOfInterest: (...a: unknown[]) => mockPois(...a),
  fetchLaunchAreas: () => Promise.resolve([]),
  fetchOwnStatus: () => Promise.resolve(null),
  fetchDiscoverProfiles: () => Promise.resolve([]),
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const poi = (extra: Record<string, unknown> = {}) => ({
  id: 'poi-1',
  name: 'Le Chai',
  subtitle: 'bar',
  description: 'Un bar du centre.',
  category: 'bar',
  latitude: 48.51,
  longitude: -2.76,
  city_slug: 'saint-brieuc',
  participant_count: 4,
  accent: 'pink',
  icon: 'x',
  is_premium: false,
  starts_at: null,
  action: 'outings',
  ...extra,
});
const clients: QueryClient[] = [];
function renderVenue() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <VenueDetailScreen navigation={navigation} route={{ params: { venue: 'Le Chai' } }} />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('VenueDetailScreen (backend)', () => {
  it("shows the venue's own photo when it has one", async () => {
    mockPois.mockResolvedValue([poi({ photo_url: 'https://img.example/chai.jpg' })]);
    renderVenue();
    expect(await screen.findByTestId('venue-hero-photo')).toBeTruthy();
    expect(screen.getByText('Un bar du centre.')).toBeTruthy();
  });

  it('shows no stock photo that would pass for the real place', async () => {
    mockPois.mockResolvedValue([poi()]);
    renderVenue();
    expect(await screen.findByText('Un bar du centre.')).toBeTruthy();
    expect(screen.queryByTestId('venue-hero-photo')).toBeNull();
  });
});

describe('IncomingRequestScreen (backend)', () => {
  it('points to the conversation instead of showing a made-up request', () => {
    render(<IncomingRequestScreen navigation={navigation} />);
    expect(screen.getByText('Tes invitations sont dans tes conversations')).toBeTruthy();
    expect(screen.queryByText(/Alex/)).toBeNull();
  });
});
