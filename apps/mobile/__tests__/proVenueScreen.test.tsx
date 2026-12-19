import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProVenueScreen } from '../src/screens/pro/ProVenueScreen';

const mock = {
  fetchMyVenue: jest.fn(),
  updateVenue: jest.fn(),
  locate: jest.fn(),
};
jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/lib/venueLocation', () => ({
  locateVenueHere: (...a: unknown[]) => mock.locate(...a),
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchMyVenue: (...a: unknown[]) => mock.fetchMyVenue(...a),
  updateVenue: (...a: unknown[]) => mock.updateVenue(...a),
  venuePhotoUrl: (path: string) => `https://cdn.test/${path}`,
}));

const venue = {
  id: 'v1',
  name: 'Le Chai',
  city_slug: 'saint-brieuc',
  description: 'Cave à cocktails',
  address: '1 rue du Port',
  hours: '18h – 2h',
  vibe: 'Cocktails',
  photo_paths: [],
  category: 'bar',
  latitude: null,
  longitude: null,
  logo_path: null,
  phone: '',
  website: '',
  practical_info: '',
  plan: null,
  is_published: true,
  member_role: 'owner',
};
const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <ProVenueScreen navigation={navigation} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  mock.fetchMyVenue.mockResolvedValue(venue);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('TÉCAP PRO venue sheet', () => {
  it('saves the new fields: category, contact, practical info', async () => {
    mock.updateVenue.mockResolvedValue({ ...venue });
    renderScreen();
    fireEvent.press(await screen.findByTestId('venue-category-club'));
    fireEvent.changeText(screen.getByTestId('venue-phone'), '02 96 00 00 00');
    fireEvent.changeText(screen.getByTestId('venue-website'), 'https://lechai.fr');
    fireEvent.changeText(screen.getByTestId('venue-practical'), 'Terrasse chauffée');
    fireEvent.press(screen.getByTestId('venue-save'));
    await waitFor(() => expect(mock.updateVenue).toHaveBeenCalledTimes(1));
    expect(mock.updateVenue.mock.calls[0]![0]).toBe('v1');
    expect(mock.updateVenue.mock.calls[0]![1]).toMatchObject({
      category: 'club',
      phone: '02 96 00 00 00',
      website: 'https://lechai.fr',
      practicalInfo: 'Terrasse chauffée',
    });
    expect(await screen.findByText('Fiche enregistrée.')).toBeTruthy();
  });

  it('refuses a website that is not http(s), without calling the server', async () => {
    renderScreen();
    fireEvent.changeText(await screen.findByTestId('venue-website'), 'javascript:alert(1)');
    fireEvent.press(screen.getByTestId('venue-save'));
    expect(await screen.findByText('Le site doit commencer par http:// ou https://.')).toBeTruthy();
    expect(mock.updateVenue).not.toHaveBeenCalled();
  });

  it('never says the sheet is saved when the server refuses', async () => {
    mock.updateVenue.mockRejectedValue(new TypeError('Network request failed'));
    renderScreen();
    fireEvent.press(await screen.findByTestId('venue-save'));
    expect(await screen.findByText(/Ta fiche n’a pas été enregistrée/)).toBeTruthy();
    expect(screen.queryByText('Fiche enregistrée.')).toBeNull();
  });

  it('places the pin from the device position and saves it with the sheet', async () => {
    mock.locate.mockResolvedValue({ status: 'ok', latitude: 48.514, longitude: -2.765 });
    mock.updateVenue.mockResolvedValue({ ...venue });
    renderScreen();
    fireEvent.press(await screen.findByTestId('venue-locate'));
    expect(await screen.findByText(/Position relevée/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-save'));
    await waitFor(() => expect(mock.updateVenue).toHaveBeenCalledTimes(1));
    expect(mock.updateVenue.mock.calls[0]![1]).toMatchObject({
      latitude: 48.514,
      longitude: -2.765,
    });
  });

  it('keeps the sheet without a pin when the location is refused, and says why', async () => {
    mock.locate.mockResolvedValue({ status: 'denied' });
    renderScreen();
    fireEvent.press(await screen.findByTestId('venue-locate'));
    expect(await screen.findByText(/localisation est refusée/)).toBeTruthy();
    expect(screen.getByText(/Pas de repère/)).toBeTruthy();
  });

  it('adjusts the pin with pasted coordinates and small moves, without geocoding', async () => {
    mock.updateVenue.mockResolvedValue({ ...venue });
    renderScreen();
    const input = await screen.findByTestId('venue-coordinates-input');
    fireEvent.changeText(input, '12 rue du Port');
    fireEvent.press(screen.getByTestId('venue-coordinates-apply'));
    expect(screen.getByText(/Attendu : latitude, longitude/)).toBeTruthy();
    fireEvent.changeText(input, '48.5, -2.7');
    fireEvent.press(screen.getByTestId('venue-coordinates-apply'));
    fireEvent.press(screen.getByTestId('venue-nudge-10-0'));
    fireEvent.press(screen.getByTestId('venue-save'));
    await waitFor(() => expect(mock.updateVenue).toHaveBeenCalledTimes(1));
    const saved = mock.updateVenue.mock.calls[0]![1] as { latitude: number; longitude: number };
    expect(saved.latitude).toBeCloseTo(48.50009, 5);
    expect(saved.longitude).toBe(-2.7);
  });

  it('previews the sheet as users see it, from the draft', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('venue-preview-toggle'));
    expect(screen.getByTestId('venue-preview')).toBeTruthy();
    expect(screen.getAllByText('Le Chai').length).toBeGreaterThan(0);
    expect(screen.queryByText('02 96 00 00 00')).toBeNull();
    fireEvent.changeText(screen.getByTestId('venue-phone'), '02 96 00 00 00');
    expect(screen.getByText('02 96 00 00 00')).toBeTruthy();
  });

  it('is read-only for staff: no save button, no logo or photo change', async () => {
    mock.fetchMyVenue.mockResolvedValue({ ...venue, member_role: 'staff' });
    renderScreen();
    expect(await screen.findByText(/Seul le propriétaire du compte modifie la fiche/)).toBeTruthy();
    expect(screen.queryByTestId('venue-save')).toBeNull();
    expect(screen.queryByTestId('venue-add-photo')).toBeNull();
    expect(screen.queryByTestId('venue-logo-pick')).toBeNull();
    expect(screen.queryByTestId('venue-locate')).toBeNull();
    expect(screen.queryByTestId('venue-coordinates-input')).toBeNull();
  });
});
