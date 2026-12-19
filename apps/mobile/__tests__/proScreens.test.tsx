import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PartnerFeed, partnerLabel } from '../src/components/PartnerFeed';
import { ProEventsScreen } from '../src/screens/pro/ProEventsScreen';
import { ProHomeScreen } from '../src/screens/pro/ProHomeScreen';
import { ProOffersScreen } from '../src/screens/pro/ProOffersScreen';

const mock = {
  fetchMyVenue: jest.fn(),
  fetchVenueEvents: jest.fn(),
  fetchVenueOffers: jest.fn(),
  saveVenueEvent: jest.fn(),
  saveVenueOffer: jest.fn(),
  deleteVenueEvent: jest.fn(),
  fetchPartnerFeed: jest.fn(),
  fetchMyVenueStats: jest.fn(),
  fetchEventInterest: jest.fn(),
};
jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchMyVenue: (...a: unknown[]) => mock.fetchMyVenue(...a),
  fetchVenueEvents: (...a: unknown[]) => mock.fetchVenueEvents(...a),
  fetchVenueOffers: (...a: unknown[]) => mock.fetchVenueOffers(...a),
  saveVenueEvent: (...a: unknown[]) => mock.saveVenueEvent(...a),
  saveVenueOffer: (...a: unknown[]) => mock.saveVenueOffer(...a),
  deleteVenueEvent: (...a: unknown[]) => mock.deleteVenueEvent(...a),
  fetchPartnerFeed: (...a: unknown[]) => mock.fetchPartnerFeed(...a),
  fetchMyVenueStats: (...a: unknown[]) => mock.fetchMyVenueStats(...a),
  fetchEventInterest: (...a: unknown[]) => mock.fetchEventInterest(...a),
}));

const venue = {
  id: 'v1',
  name: 'Le Chai',
  city_slug: 'saint-brieuc',
  description: '',
  address: '',
  hours: '',
  vibe: '',
  photo_paths: [],
  plan: 'premium',
  is_published: false,
  is_promoted: false,
};
const navigation = { navigate: jest.fn(), goBack: jest.fn() };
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
  mock.fetchMyVenue.mockResolvedValue(venue);
  mock.fetchVenueEvents.mockResolvedValue([]);
  mock.fetchVenueOffers.mockResolvedValue([]);
  mock.fetchPartnerFeed.mockResolvedValue({ events: [], offers: [] });
  mock.fetchMyVenueStats.mockResolvedValue([]);
  mock.fetchEventInterest.mockResolvedValue([]);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('TÉCAP PRO access', () => {
  it('says there is nothing to manage when no venue is attached to the account', async () => {
    mock.fetchMyVenue.mockResolvedValue(null);
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect(await screen.findByText('Aucun établissement rattaché')).toBeTruthy();
    expect(screen.queryByTestId('pro-plan')).toBeNull();
  });

  it('shows an honest error with a retry when the venue cannot be loaded', async () => {
    mock.fetchMyVenue.mockRejectedValueOnce(new TypeError('Network request failed'));
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect(await screen.findByText('Espace PRO indisponible')).toBeTruthy();
    mock.fetchMyVenue.mockResolvedValue(venue);
    fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByTestId('pro-plan')).toBeTruthy();
  });
});

describe('TÉCAP PRO home', () => {
  it('shows the plan as a label with no price, and the publication status', async () => {
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect(await screen.findByText('Partenaire Premium')).toBeTruthy();
    expect(screen.getByText('• Mise en avant prioritaire')).toBeTruthy();
    expect(screen.getByText('Pas encore visible')).toBeTruthy();
    expect(screen.getByText(/aucun paiement ni abonnement/)).toBeTruthy();
    expect(screen.queryByText(/€/)).toBeNull();
    fireEvent.press(screen.getByTestId('pro-row-ProEvents'));
    expect(navigation.navigate).toHaveBeenCalledWith('ProEvents');
  });

  it('shows the venue’s own figures as totals, with no person in them', async () => {
    mock.fetchMyVenueStats.mockResolvedValue([
      {
        venueId: 'v1',
        venueName: 'Le Chai',
        citySlug: 'saint-brieuc',
        scans: 12,
        registrations: 4,
        validated: 3,
        conversion: 0.25,
      },
    ]);
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect((await screen.findByTestId('my-figures-scans')).props.children).toBe('12');
    expect(screen.getByTestId('my-figures-conversion').props.children).toBe('25 %');
    expect(screen.getByText(/jamais qui a scanné ni où/)).toBeTruthy();
  });

  it('sums the interest of the venue’s events, as totals only', async () => {
    mock.fetchEventInterest.mockResolvedValue([
      { eventId: 'e1', eventName: 'A', startsAt: '2030-12-12T20:00:00Z', interested: 5, going: 2 },
      { eventId: 'e2', eventName: 'B', startsAt: '2030-12-19T20:00:00Z', interested: 1, going: 3 },
    ]);
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect(await screen.findByText('6 intéressé(s) · 5 y vont')).toBeTruthy();
    expect(screen.getByText(/jamais qui, seulement combien/)).toBeTruthy();
  });

  it('says so, without a zero, when the counters cannot be read', async () => {
    mock.fetchEventInterest.mockRejectedValue(new TypeError('Network request failed'));
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect(await screen.findByText('Compteurs indisponibles pour le moment.')).toBeTruthy();
    expect(screen.queryByText(/intéressé\(s\)/)).toBeNull();
  });

  it('lists what the sheet still lacks, and nothing once it is complete', async () => {
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect(await screen.findByTestId('pro-sheet-todo')).toBeTruthy();
    expect(screen.getByText(/ton lieu n’apparaît pas sur la carte/)).toBeTruthy();
  });

  it('shows no checklist for a complete sheet', async () => {
    mock.fetchMyVenue.mockResolvedValue({
      ...venue,
      category: 'bar',
      latitude: 48.5,
      longitude: -2.7,
      logo_path: 'v1/logo.png',
      photo_paths: ['v1/a.jpg'],
    });
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect(await screen.findByTestId('pro-plan')).toBeTruthy();
    expect(screen.queryByTestId('pro-sheet-todo')).toBeNull();
  });

  it('asks to define the plan when none is set', async () => {
    mock.fetchMyVenue.mockResolvedValue({ ...venue, plan: null, is_published: true });
    renderWith(<ProHomeScreen navigation={navigation} />);
    expect(await screen.findByText(/formule n’est pas encore définie/)).toBeTruthy();
    expect(screen.getByText('Visible des utilisateurs')).toBeTruthy();
  });
});

describe('TÉCAP PRO events', () => {
  it('shows an empty state, then creates an event from the form', async () => {
    mock.saveVenueEvent.mockResolvedValue({});
    renderWith(<ProEventsScreen navigation={navigation} />);
    expect(await screen.findByText('Aucun événement')).toBeTruthy();
    fireEvent.press(screen.getByTestId('event-new'));
    fireEvent.changeText(screen.getByLabelText('Nom'), 'Soirée salsa');
    fireEvent.changeText(screen.getByLabelText('Date'), '12/12/2030');
    fireEvent.press(screen.getByTestId('event-save'));
    await waitFor(() => expect(mock.saveVenueEvent).toHaveBeenCalledTimes(1));
    const [venueId, input] = mock.saveVenueEvent.mock.calls[0]!;
    expect(venueId).toBe('v1');
    expect(input).toMatchObject({ name: 'Soirée salsa', published: true });
    expect(await screen.findByText('Événement créé.')).toBeTruthy();
  });

  it('validates the date before calling the server', async () => {
    renderWith(<ProEventsScreen navigation={navigation} />);
    fireEvent.press(await screen.findByTestId('event-new'));
    fireEvent.changeText(screen.getByLabelText('Nom'), 'Soirée salsa');
    fireEvent.changeText(screen.getByLabelText('Date'), 'bientôt');
    fireEvent.press(screen.getByTestId('event-save'));
    expect(await screen.findByText('Date invalide. Format attendu : JJ/MM/AAAA.')).toBeTruthy();
    expect(mock.saveVenueEvent).not.toHaveBeenCalled();
  });

  it('keeps the form open and says nothing was saved when the server refuses', async () => {
    mock.saveVenueEvent.mockRejectedValue(new TypeError('Network request failed'));
    renderWith(<ProEventsScreen navigation={navigation} />);
    fireEvent.press(await screen.findByTestId('event-new'));
    fireEvent.changeText(screen.getByLabelText('Nom'), 'Soirée salsa');
    fireEvent.changeText(screen.getByLabelText('Date'), '12/12/2030');
    fireEvent.press(screen.getByTestId('event-save'));
    expect(await screen.findByText(/L’événement n’a pas été enregistré/)).toBeTruthy();
    expect(screen.getByTestId('event-form')).toBeTruthy();
  });

  it('shows each published event’s counters, and none for a draft', async () => {
    const base = {
      description: '',
      info: '',
      starts_at: '2030-12-12T20:00:00Z',
      ends_at: '2030-12-13T01:00:00Z',
    };
    mock.fetchVenueEvents.mockResolvedValue([
      { ...base, id: 'e1', name: 'Soirée salsa', is_published: true },
      { ...base, id: 'e2', name: 'Brouillon', is_published: false },
    ]);
    mock.fetchEventInterest.mockResolvedValue([
      {
        eventId: 'e1',
        eventName: 'Soirée salsa',
        startsAt: base.starts_at,
        interested: 7,
        going: 3,
      },
    ]);
    renderWith(<ProEventsScreen navigation={navigation} />);
    expect((await screen.findByTestId('event-interest-e1')).props.children).toBe(
      '7 intéressé(s) · 3 y vont',
    );
    expect(screen.queryByTestId('event-interest-e2')).toBeNull();
  });

  it('sends the practical info with the event', async () => {
    mock.saveVenueEvent.mockResolvedValue({});
    renderWith(<ProEventsScreen navigation={navigation} />);
    fireEvent.press(await screen.findByTestId('event-new'));
    fireEvent.changeText(screen.getByLabelText('Nom'), 'Soirée salsa');
    fireEvent.changeText(screen.getByLabelText('Infos pratiques'), 'Entrée libre');
    fireEvent.changeText(screen.getByLabelText('Date'), '12/12/2030');
    fireEvent.press(screen.getByTestId('event-save'));
    await waitFor(() => expect(mock.saveVenueEvent).toHaveBeenCalledTimes(1));
    expect(mock.saveVenueEvent.mock.calls[0]![1]).toMatchObject({ info: 'Entrée libre' });
  });

  it('asks for a second tap before deleting an event', async () => {
    mock.fetchVenueEvents.mockResolvedValue([
      {
        id: 'e1',
        name: 'Soirée salsa',
        description: '',
        starts_at: '2030-12-12T20:00:00Z',
        ends_at: '2030-12-13T01:00:00Z',
        is_published: true,
      },
    ]);
    mock.deleteVenueEvent.mockResolvedValue(undefined);
    renderWith(<ProEventsScreen navigation={navigation} />);
    fireEvent.press(await screen.findByText('Supprimer'));
    expect(mock.deleteVenueEvent).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Confirmer'));
    await waitFor(() => expect(mock.deleteVenueEvent).toHaveBeenCalledWith('v1', 'e1'));
  });
});

describe('TÉCAP PRO offers', () => {
  it('creates an exclusive offer', async () => {
    mock.saveVenueOffer.mockResolvedValue({});
    renderWith(<ProOffersScreen navigation={navigation} />);
    fireEvent.press(await screen.findByTestId('offer-new'));
    fireEvent.changeText(screen.getByLabelText('Titre'), 'Un cocktail offert');
    fireEvent.changeText(screen.getByLabelText('Valable jusqu’au'), '31/12/2030');
    fireEvent.press(screen.getByTestId('offer-save'));
    await waitFor(() => expect(mock.saveVenueOffer).toHaveBeenCalledTimes(1));
    expect(mock.saveVenueOffer.mock.calls[0]![1]).toMatchObject({
      title: 'Un cocktail offert',
      published: true,
    });
  });
});

describe('TÉCAP PRO offer types', () => {
  it('sends the chosen type, and links an event offer to one of the venue’s events', async () => {
    mock.saveVenueOffer.mockResolvedValue({});
    mock.fetchVenueEvents.mockResolvedValue([
      {
        id: 'e1',
        name: 'Soirée salsa',
        description: '',
        info: '',
        starts_at: '2030-12-12T20:00:00Z',
        ends_at: '2030-12-13T01:00:00Z',
        is_published: true,
      },
    ]);
    renderWith(<ProOffersScreen navigation={navigation} />);
    fireEvent.press(await screen.findByTestId('offer-new'));
    fireEvent.press(screen.getByTestId('offer-kind-event'));
    fireEvent.changeText(screen.getByLabelText('Titre'), 'Entrée offerte');
    fireEvent.changeText(screen.getByLabelText('Valable jusqu’au'), '31/12/2030');
    fireEvent.press(screen.getByTestId('offer-save'));
    expect(await screen.findByText('Choisis l’événement concerné par cette offre.')).toBeTruthy();
    expect(mock.saveVenueOffer).not.toHaveBeenCalled();
    fireEvent.press(await screen.findByTestId('offer-event-e1'));
    fireEvent.press(screen.getByTestId('offer-save'));
    await waitFor(() => expect(mock.saveVenueOffer).toHaveBeenCalledTimes(1));
    expect(mock.saveVenueOffer.mock.calls[0]![1]).toMatchObject({ kind: 'event', eventId: 'e1' });
  });

  it('only offers the event choice for an event offer', async () => {
    renderWith(<ProOffersScreen navigation={navigation} />);
    fireEvent.press(await screen.findByTestId('offer-new'));
    expect(screen.queryByTestId('offer-event-choice')).toBeNull();
    fireEvent.press(screen.getByTestId('offer-kind-event'));
    expect(screen.getByTestId('offer-event-choice')).toBeTruthy();
    fireEvent.press(screen.getByTestId('offer-kind-happy_hour'));
    expect(screen.queryByTestId('offer-event-choice')).toBeNull();
  });
});

describe('partner content for users', () => {
  const item = (over = {}) => ({
    kind: 'event',
    id: 'e1',
    title: 'Soirée salsa',
    description: '',
    venueId: 'v1',
    venueName: 'Le Chai',
    when: '2030-12-12T20:00:00Z',
    promoted: false,
    ...over,
  });

  it('labels partner content, and only spotlighted content as sponsored', () => {
    expect(partnerLabel({ promoted: false })).toBe('Partenaire');
    expect(partnerLabel({ promoted: true })).toBe('Sponsorisé');
  });

  it('lists real items with their label and opens the venue', async () => {
    mock.fetchPartnerFeed.mockResolvedValue({
      events: [item({ promoted: true })],
      offers: [{ ...item({ kind: 'offer', id: 'o1', title: 'Cocktail offert' }) }],
    });
    renderWith(<PartnerFeed citySlug='saint-brieuc' navigation={navigation} />);
    expect(await screen.findByText('Sponsorisé')).toBeTruthy();
    expect(screen.getByText('Partenaire')).toBeTruthy();
    fireEvent.press(screen.getByTestId('partner-event-e1'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'OutingsTab',
      params: { screen: 'VenueDetail', params: { venue: 'Le Chai' } },
    });
  });

  it('large cards are illustrated and carry a single call to action', async () => {
    mock.fetchPartnerFeed.mockResolvedValue({
      events: [item({ photoUrl: 'https://cdn.test/a.jpg' })],
      offers: [item({ kind: 'offer', id: 'o1', title: 'Cocktail offert' })],
    });
    renderWith(<PartnerFeed citySlug='saint-brieuc' navigation={navigation} variant='large' />);
    expect(await screen.findByText('Voir le lieu')).toBeTruthy();
    expect(screen.getByText('Voir l’offre')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(2);
    fireEvent.press(screen.getByTestId('partner-cta-offer-o1'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'OutingsTab',
      params: { screen: 'VenueDetail', params: { venue: 'Le Chai' } },
    });
  });

  it('shows an empty state when asked and nothing is published, and nothing otherwise', async () => {
    const quiet = renderWith(<PartnerFeed citySlug='saint-brieuc' navigation={navigation} />);
    await waitFor(() => expect(mock.fetchPartnerFeed).toHaveBeenCalled());
    await act(async () => {});
    expect(quiet.toJSON()).toBeNull();
    renderWith(<PartnerFeed citySlug='saint-brieuc' navigation={navigation} showEmpty />);
    expect(await screen.findByText('Aucune proposition partenaire pour l’instant.')).toBeTruthy();
  });
});
