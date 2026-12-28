import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PartnerShowcase } from '../src/components/venue/PartnerShowcase';
import { distanceKm, distanceLabel } from '../src/lib/distance';
import { useNearby } from '../src/state/useNearby';

const mockVenues = jest.fn();
const mockAgenda = jest.fn();
const mockLocate = jest.fn();

jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchPublishedVenues: (...args: unknown[]) => mockVenues(...args),
  fetchAgenda: (...args: unknown[]) => mockAgenda(...args),
}));
jest.mock('../src/lib/geolocation', () => ({
  ...jest.requireActual('../src/lib/geolocation'),
  requestApproximateLocation: () => mockLocate(),
}));
jest.mock('../src/lib/runtime', () => ({ isBackendEnabled: true, isDemoMode: false }));

const venue = (id: string, name: string, latitude: number) => ({
  id,
  name,
  city_slug: 'saint-brieuc',
  description: '',
  address: '',
  hours: '',
  vibe: '',
  photo_paths: [],
  category: 'bar',
  latitude,
  longitude: -2.76,
  logo_path: null,
  phone: '',
  website: '',
  practical_info: '',
});

const navigation = { navigate: jest.fn() };

function renderShowcase() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PartnerShowcase navigation={navigation} />
    </QueryClientProvider>,
  );
}

const names = () =>
  screen.getAllByTestId(/^holo-v/).map((card) => String(card.props.accessibilityLabel));

beforeEach(() => {
  jest.clearAllMocks();
  useNearby.getState().forget();
  mockAgenda.mockResolvedValue([]);
  mockVenues.mockResolvedValue([venue('v1', 'Alpha', 48.9), venue('v2', 'Bravo', 48.51)]);
});

describe('partner holographic cards', () => {
  it('open the venue they stand for', async () => {
    renderShowcase();
    fireEvent.press(await screen.findByTestId('holo-v1'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'OutingsTab',
      params: { screen: 'VenueDetail', params: { venue: 'Alpha', venueId: 'v1' } },
    });
  });

  it('sort by distance only once the person asks for it', async () => {
    mockLocate.mockResolvedValue({ status: 'granted', latitude: 48.51, longitude: -2.76 });
    renderShowcase();
    await screen.findByTestId('holo-v1');
    expect(mockLocate).not.toHaveBeenCalled();
    expect(names()[0]).toContain('Alpha');
    fireEvent.press(screen.getByTestId('partners-nearby'));
    await waitFor(() => expect(names()[0]).toContain('Bravo'));
    expect(names()[0]).toContain('à environ 1 km ou moins');
  });

  it('say when the location is refused, without inventing a distance', async () => {
    mockLocate.mockResolvedValue({ status: 'denied', reason: 'permission' });
    renderShowcase();
    fireEvent.press(await screen.findByTestId('partners-nearby'));
    expect(await screen.findByText(/Localisation refusée/)).toBeTruthy();
    expect(names().join(' ')).not.toContain('km');
  });

  it('show an open seat, not a made-up venue, when there is none', async () => {
    mockVenues.mockResolvedValue([]);
    renderShowcase();
    expect(await screen.findByTestId('holo-open-seat')).toBeTruthy();
    expect(screen.queryByTestId(/^holo-v/)).toBeNull();
  });
});

describe('distance', () => {
  it('measures and never claims more precision than the position has', () => {
    const a = { latitude: 48.5, longitude: -2.76 };
    expect(distanceKm(a, a)).toBe(0);
    expect(distanceKm(a, { latitude: 48.6, longitude: -2.76 })).toBeCloseTo(11.1, 1);
    expect(distanceLabel(0.2)).toBe('à environ 1 km ou moins');
    expect(distanceLabel(11.1)).toBe('à ≈ 11 km');
  });
});
