import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { PartnerVenueSection } from '../src/components/venue/PartnerVenueSection';
import { EventInterestButtons } from '../src/components/venue/EventInterestButtons';
import { venueToPoi } from '../src/hooks/useMapPois';
import { dayKey, dayLabel, type AgendaEvent } from '../src/lib/agenda';
import { AgendaScreen } from '../src/screens/AgendaScreen';

let mockBackend = true;
const mock = {
  fetchMyEventInterest: jest.fn(),
  setEventInterest: jest.fn(),
  fetchAgenda: jest.fn(),
  fetchLaunchAreas: jest.fn(),
};
jest.mock('../src/lib/runtime', () => ({
  get isBackendEnabled() {
    return mockBackend;
  },
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchMyEventInterest: (...a: unknown[]) => mock.fetchMyEventInterest(...a),
  setEventInterest: (...a: unknown[]) => mock.setEventInterest(...a),
  fetchAgenda: (...a: unknown[]) => mock.fetchAgenda(...a),
  fetchLaunchAreas: (...a: unknown[]) => mock.fetchLaunchAreas(...a),
  venuePhotoUrl: (path: string) => `https://cdn.test/${path}`,
}));

const clients: QueryClient[] = [];
function renderWith(node: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
beforeEach(() => {
  jest.clearAllMocks();
  mockBackend = true;
  mock.fetchMyEventInterest.mockResolvedValue({});
  mock.setEventInterest.mockResolvedValue(null);
  mock.fetchAgenda.mockResolvedValue([]);
  mock.fetchLaunchAreas.mockResolvedValue([]);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

const selected = (testID: string) => screen.getByTestId(testID).props.accessibilityState.selected;
const enabled = (testID: string) => !screen.getByTestId(testID).props.accessibilityState.disabled;

describe('interest buttons', () => {
  it('shows the user’s own state, one at a time', async () => {
    mock.fetchMyEventInterest.mockResolvedValue({ e1: 'going' });
    renderWith(<EventInterestButtons eventId='e1' />);
    await waitFor(() => expect(selected('interest-going-e1')).toBe(true));
    expect(selected('interest-interested-e1')).toBe(false);
  });

  it('shows the choice at once, replaces the other one, and clears on a second press', async () => {
    let release: (value: unknown) => void = () => {};
    mock.setEventInterest.mockImplementationOnce(
      () => new Promise((resolve) => (release = resolve)),
    );
    renderWith(<EventInterestButtons eventId='e1' />);
    await waitFor(() => expect(mock.fetchMyEventInterest).toHaveBeenCalled());
    fireEvent.press(await screen.findByTestId('interest-interested-e1'));
    // Optimistic: lit before the server has answered.
    await waitFor(() => expect(selected('interest-interested-e1')).toBe(true));
    expect(mock.setEventInterest).toHaveBeenCalledWith('e1', 'interested');
    // What the server will say once the mutation settles and the list is read again.
    mock.fetchMyEventInterest.mockResolvedValue({ e1: 'interested' });
    await act(async () => release('interested'));
    await waitFor(() => expect(enabled('interest-going-e1')).toBe(true));
    expect(selected('interest-interested-e1')).toBe(true);

    mock.setEventInterest.mockResolvedValueOnce('going');
    mock.fetchMyEventInterest.mockResolvedValue({ e1: 'going' });
    fireEvent.press(screen.getByTestId('interest-going-e1'));
    await waitFor(() => expect(mock.setEventInterest).toHaveBeenLastCalledWith('e1', 'going'));
    await waitFor(() => expect(selected('interest-going-e1')).toBe(true));
    expect(selected('interest-interested-e1')).toBe(false);
    await waitFor(() => expect(enabled('interest-going-e1')).toBe(true));

    mock.setEventInterest.mockResolvedValueOnce(null);
    mock.fetchMyEventInterest.mockResolvedValue({});
    fireEvent.press(screen.getByTestId('interest-going-e1'));
    await waitFor(() => expect(mock.setEventInterest).toHaveBeenLastCalledWith('e1', null));
    await waitFor(() => expect(selected('interest-going-e1')).toBe(false));
  });

  it('goes back to the previous state and says so when the server refuses', async () => {
    mock.fetchMyEventInterest.mockResolvedValue({ e1: 'interested' });
    mock.setEventInterest.mockRejectedValue(new TypeError('Network request failed'));
    renderWith(<EventInterestButtons eventId='e1' />);
    await waitFor(() => expect(selected('interest-interested-e1')).toBe(true));
    fireEvent.press(screen.getByTestId('interest-going-e1'));
    expect(await screen.findByTestId('interest-error-e1')).toBeTruthy();
    expect(screen.getByText(/Ton choix n’a pas été enregistré/)).toBeTruthy();
    await waitFor(() => expect(selected('interest-interested-e1')).toBe(true));
    expect(selected('interest-going-e1')).toBe(false);
  });

  it('ignores a second tap while the first one is on its way', async () => {
    let release: (value: unknown) => void = () => {};
    mock.setEventInterest.mockImplementationOnce(
      () => new Promise((resolve) => (release = resolve)),
    );
    renderWith(<EventInterestButtons eventId='e1' />);
    fireEvent.press(await screen.findByTestId('interest-interested-e1'));
    await waitFor(() => expect(mock.setEventInterest).toHaveBeenCalledTimes(1));
    fireEvent.press(screen.getByTestId('interest-going-e1'));
    expect(mock.setEventInterest).toHaveBeenCalledTimes(1);
    // Let the first one finish so nothing is left pending.
    await act(async () => release('interested'));
  });
});

function agendaEvent(id: string, startMs: number, over: Partial<AgendaEvent> = {}): AgendaEvent {
  return {
    id,
    name: `Soirée ${id}`,
    description: '',
    info: '',
    startsAt: new Date(startMs).toISOString(),
    endsAt: new Date(startMs + 4 * 3600 * 1000).toISOString(),
    venueId: `v-${id}`,
    venueName: `Lieu ${id}`,
    category: 'bar',
    ...over,
  };
}
const navigation = { navigate: jest.fn(), goBack: jest.fn() };

describe('agenda', () => {
  const soon = Date.now() + 3600 * 1000;

  it('lists upcoming events and filters them by category, then resets', async () => {
    mock.fetchAgenda.mockResolvedValue([
      agendaEvent('a', soon),
      agendaEvent('b', soon + 3600 * 1000, { category: 'club' }),
    ]);
    renderWith(<AgendaScreen navigation={navigation} />);
    expect(await screen.findByText('Soirée a')).toBeTruthy();
    expect(screen.getByText('Soirée b')).toBeTruthy();
    fireEvent.press(screen.getByTestId('agenda-category-club'));
    expect(screen.queryByText('Soirée a')).toBeNull();
    expect(screen.getByText('Soirée b')).toBeTruthy();
    fireEvent.press(screen.getByTestId('agenda-category-all'));
    expect(screen.getByText('Soirée a')).toBeTruthy();
  });

  it('puts a dot on the day of an event and lists only that day when picked', async () => {
    const later = soon + 3 * 24 * 3600 * 1000;
    mock.fetchAgenda.mockResolvedValue([agendaEvent('a', soon), agendaEvent('b', later)]);
    renderWith(<AgendaScreen navigation={navigation} />);
    await screen.findByText('Soirée a');
    fireEvent.press(screen.getByTestId('agenda-view-calendar'));
    const today = dayKey(new Date(soon));
    if (!screen.queryByTestId(`calendar-day-${today}`))
      fireEvent.press(screen.getByTestId('calendar-prev'));
    expect(screen.getByTestId(`calendar-dot-${today}`)).toBeTruthy();
    fireEvent.press(screen.getByTestId(`calendar-day-${today}`));
    expect(screen.getByText('Soirée a')).toBeTruthy();
    expect(screen.queryByText('Soirée b')).toBeNull();
    fireEvent.press(screen.getByTestId(`calendar-day-${today}`));
    expect(screen.getByText('Soirée b')).toBeTruthy();
  });

  it('says so, and offers to clear the filters, when nothing matches', async () => {
    mock.fetchAgenda.mockResolvedValue([agendaEvent('a', soon + 20 * 24 * 3600 * 1000)]);
    renderWith(<AgendaScreen navigation={navigation} />);
    await screen.findByText('Soirée a');
    fireEvent.press(screen.getByTestId('agenda-range-today'));
    expect(screen.getByTestId('agenda-none')).toBeTruthy();
    fireEvent.press(screen.getByTestId('agenda-reset'));
    expect(screen.getByText('Soirée a')).toBeTruthy();
  });

  it('groups the list by day, and shows the user’s own choices on request', async () => {
    mock.fetchMyEventInterest.mockResolvedValue({ b: 'going' });
    mock.fetchAgenda.mockResolvedValue([
      agendaEvent('a', soon),
      agendaEvent('b', soon + 5 * 24 * 3600 * 1000),
    ]);
    renderWith(<AgendaScreen navigation={navigation} />);
    await screen.findByText('Soirée a');
    expect(screen.getByText(dayLabel(dayKey(new Date(soon))))).toBeTruthy();
    fireEvent.press(await screen.findByTestId('agenda-mine'));
    expect(screen.queryByText('Soirée a')).toBeNull();
    expect(screen.getByText('Soirée b')).toBeTruthy();
    fireEvent.press(screen.getByTestId('agenda-mine'));
    expect(screen.getByText('Soirée a')).toBeTruthy();
  });

  it('offers no own-choices filter before there is any', async () => {
    mock.fetchAgenda.mockResolvedValue([agendaEvent('a', soon)]);
    renderWith(<AgendaScreen navigation={navigation} />);
    await screen.findByText('Soirée a');
    expect(screen.queryByTestId('agenda-mine')).toBeNull();
    expect(screen.queryByTestId('event-calendar')).toBeNull();
  });

  it('opens the venue sheet by id from an event', async () => {
    mock.fetchAgenda.mockResolvedValue([agendaEvent('a', soon)]);
    renderWith(<AgendaScreen navigation={navigation} />);
    fireEvent.press(await screen.findByTestId('agenda-venue-a'));
    expect(navigation.navigate).toHaveBeenCalledWith('VenueDetail', {
      venue: 'Lieu a',
      venueId: 'v-a',
    });
  });

  it('shows an honest empty state, an error with a retry, and never sample events in demo mode', async () => {
    renderWith(<AgendaScreen navigation={navigation} />);
    expect(await screen.findByText('Aucune soirée annoncée')).toBeTruthy();

    mock.fetchAgenda.mockRejectedValueOnce(new TypeError('Network request failed'));
    renderWith(<AgendaScreen navigation={navigation} />);
    expect((await screen.findAllByText('Agenda indisponible')).length).toBeGreaterThan(0);

    mockBackend = false;
    mock.fetchAgenda.mockClear();
    renderWith(<AgendaScreen navigation={navigation} />);
    expect((await screen.findAllByText('Mode démo')).length).toBeGreaterThan(0);
    expect(mock.fetchAgenda).not.toHaveBeenCalled();
  });
});

describe('partner venue for users', () => {
  const venue = {
    id: 'v1',
    name: 'Le Chai',
    city_slug: 'saint-brieuc',
    description: 'Cave à cocktails',
    address: '1 rue du Port',
    hours: '18h – 2h',
    vibe: 'Cocktails',
    photo_paths: ['v1/a.jpg'],
    category: 'bar' as const,
    latitude: 48.5,
    longitude: -2.7,
    logo_path: 'v1/logo.png',
    phone: '02 96 00 00 00',
    website: 'https://lechai.fr',
    practical_info: 'Terrasse chauffée',
  };
  const event = agendaEvent('e1', Date.now() + 3600 * 1000, {
    venueId: 'v1',
    venueName: 'Le Chai',
  });

  it('shows the sheet, the upcoming events with their buttons, and the offers with their type', async () => {
    renderWith(
      <PartnerVenueSection
        sheet={{
          venue,
          events: [event],
          offers: [
            {
              id: 'o1',
              venue_id: 'v1',
              title: 'Entrée offerte',
              description: 'Sur présentation de l’app',
              valid_until: new Date(Date.now() + 86400000).toISOString(),
              kind: 'event',
              event_id: 'e1',
            },
          ],
        }}
      />,
    );
    const sheet = screen.getByTestId('venue-sheet');
    expect(within(sheet).getByText('Terrasse chauffée')).toBeTruthy();
    expect(within(sheet).getByText('02 96 00 00 00')).toBeTruthy();
    expect(within(sheet).getByTestId('venue-action-Itinéraire')).toBeTruthy();
    expect(within(sheet).getByTestId('venue-action-Appeler')).toBeTruthy();
    expect(within(sheet).getByTestId('venue-action-Site')).toBeTruthy();
    expect(screen.getByTestId('interest-going-e1')).toBeTruthy();
    expect(screen.getByText('Offre événement')).toBeTruthy();
    expect(screen.getByText('Pour : Soirée e1')).toBeTruthy();
    expect(screen.queryByText(/€/)).toBeNull();
  });

  it('says there is nothing announced rather than inventing something', () => {
    renderWith(<PartnerVenueSection sheet={{ venue, events: [], offers: [] }} />);
    expect(screen.getByTestId('partner-no-events')).toBeTruthy();
    expect(screen.queryByText('Offres')).toBeNull();
  });
});

describe('partner markers on the map', () => {
  const base = {
    id: 'v1',
    name: 'Le Chai',
    city_slug: 'saint-brieuc',
    description: '',
    address: '',
    hours: '',
    vibe: 'Cocktails',
    photo_paths: [],
    category: 'pub' as const,
    latitude: 48.5142,
    longitude: -2.7658,
    logo_path: null,
    phone: '',
    website: '',
    practical_info: '',
  };

  it('is a marker only once the venue placed its pin, and carries the venue id', () => {
    expect(venueToPoi({ ...base, latitude: null, longitude: null }, 'Saint-Brieuc')).toBeNull();
    expect(venueToPoi(base, 'Saint-Brieuc')).toMatchObject({
      venueId: 'v1',
      category: 'bar',
      subtitle: 'Pub · partenaire',
      latitude: 48.5142,
      participantCount: 0,
    });
    expect(venueToPoi({ ...base, category: 'organizer' }, 'Saint-Brieuc')!.category).toBe(
      'tecap_event',
    );
    expect(venueToPoi({ ...base, category: null }, 'Saint-Brieuc')!.subtitle).toBe('Partenaire');
  });
});
