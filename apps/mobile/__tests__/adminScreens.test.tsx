import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { MyFigures } from '../src/components/pro/MyFigures';
import { AdminDashboardScreen } from '../src/screens/AdminDashboardScreen';
import { AdminPrivacyScreen } from '../src/screens/AdminPrivacyScreen';
import { AdminVenuesScreen } from '../src/screens/AdminVenuesScreen';
import { PartialVenueSaveError } from '../src/services/admin';

const mockSvc = {
  isPlatformAdmin: jest.fn(),
  fetchGlobalCounter: jest.fn(),
  fetchVenueRanking: jest.fn(),
  fetchMyVenueStats: jest.fn(),
  fetchAdminVenueRecords: jest.fn(),
  createAdminVenue: jest.fn(),
  updateAdminVenue: jest.fn(),
  anonymizePreregistration: jest.fn(),
};
const mockDownload = jest.fn();

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  isPlatformAdmin: (...a: unknown[]) => mockSvc.isPlatformAdmin(...a),
  fetchGlobalCounter: (...a: unknown[]) => mockSvc.fetchGlobalCounter(...a),
  fetchVenueRanking: (...a: unknown[]) => mockSvc.fetchVenueRanking(...a),
  fetchMyVenueStats: (...a: unknown[]) => mockSvc.fetchMyVenueStats(...a),
  fetchAdminVenueRecords: (...a: unknown[]) => mockSvc.fetchAdminVenueRecords(...a),
  createAdminVenue: (...a: unknown[]) => mockSvc.createAdminVenue(...a),
  updateAdminVenue: (...a: unknown[]) => mockSvc.updateAdminVenue(...a),
  anonymizePreregistration: (...a: unknown[]) => mockSvc.anonymizePreregistration(...a),
}));
jest.mock('../src/lib/qrExport', () => ({
  canExportFiles: () => true,
  downloadText: (...a: unknown[]) => mockDownload(...a),
}));

const clients: QueryClient[] = [];
function show(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
const nav = () => ({ navigate: jest.fn(), goBack: jest.fn() });

const figure = (over: Record<string, unknown> = {}) => ({
  venueId: 'v1',
  venueName: 'Le Chai',
  citySlug: 'saint-brieuc',
  scans: 40,
  registrations: 10,
  validated: 5,
  conversion: 0.125,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockSvc.isPlatformAdmin.mockResolvedValue(true);
  mockSvc.fetchGlobalCounter.mockResolvedValue({
    scans: 60,
    registrations: 20,
    validated: 8,
    byCity: [{ city: 'guingamp', registrations: 6, validated: 2 }],
  });
  mockSvc.fetchVenueRanking.mockResolvedValue([
    figure(),
    figure({
      venueId: 'v2',
      venueName: 'Le Zinc',
      citySlug: 'guingamp',
      scans: 20,
      registrations: 4,
      validated: 1,
      conversion: 0.05,
    }),
  ]);
  mockSvc.fetchAdminVenueRecords.mockResolvedValue([]);
});
afterEach(() => {
  clients.splice(0).forEach((client) => client.clear());
});

describe('admin gate', () => {
  it.each([
    ['dashboard', () => <AdminDashboardScreen navigation={nav()} />],
    ['venues', () => <AdminVenuesScreen navigation={nav()} />],
    ['privacy', () => <AdminPrivacyScreen navigation={nav()} />],
  ])('shows nothing of the %s to someone who is not an admin', async (_name, ui) => {
    mockSvc.isPlatformAdmin.mockResolvedValue(false);
    show(ui());
    expect(await screen.findByText('Réservé à l’équipe TÉCAP')).toBeTruthy();
    expect(mockSvc.fetchGlobalCounter).not.toHaveBeenCalled();
    expect(mockSvc.fetchVenueRanking).not.toHaveBeenCalled();
    expect(mockSvc.fetchAdminVenueRecords).not.toHaveBeenCalled();
  });
});

describe('dashboard', () => {
  it('shows the global counter, the ranking and the totals', async () => {
    show(<AdminDashboardScreen navigation={nav()} />);
    expect((await screen.findByTestId('global-counter-scans')).props.children).toBe('60');
    expect(screen.getByTestId('global-counter-validated').props.children).toBe('8');
    expect(screen.getByTestId('city-guingamp')).toBeTruthy();
    expect(await screen.findByText('Le Chai')).toBeTruthy();
    expect(screen.getByText('Le Zinc')).toBeTruthy();
    expect(screen.getByTestId('period-totals-scans').props.children).toBe('60');
  });

  it('asks for the selected period and city', async () => {
    show(<AdminDashboardScreen navigation={nav()} />);
    await screen.findByText('Le Chai');
    fireEvent.press(screen.getByTestId('city-filter-guingamp'));
    await waitFor(() =>
      expect(mockSvc.fetchVenueRanking).toHaveBeenLastCalledWith(
        expect.objectContaining({ citySlug: 'guingamp' }),
      ),
    );
    fireEvent.press(screen.getByTestId('period-all'));
    await waitFor(() =>
      expect(mockSvc.fetchVenueRanking).toHaveBeenLastCalledWith({
        from: undefined,
        citySlug: 'guingamp',
      }),
    );
  });

  it('exports what is shown, as figures only', async () => {
    show(<AdminDashboardScreen navigation={nav()} />);
    await screen.findByText('Le Chai');
    fireEvent.press(screen.getByTestId('export-csv'));
    expect(mockDownload).toHaveBeenCalledTimes(1);
    const [name, csv] = mockDownload.mock.calls[0] as [string, string];
    expect(name).toMatch(/^tecap-chiffres-toutes-villes-30d-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(csv).toContain('Le Chai;Saint-Brieuc;40;10;5;12,5');
    expect(csv).toContain('Total;;60;14;6;10');
  });

  it('explains an empty ranking instead of showing zeros', async () => {
    mockSvc.fetchVenueRanking.mockResolvedValue([]);
    show(<AdminDashboardScreen navigation={nav()} />);
    expect(await screen.findByText('Aucun lieu à classer')).toBeTruthy();
    expect(screen.queryByTestId('export-csv')).toBeNull();
  });

  it('says when the ranking cannot be read and offers a retry', async () => {
    mockSvc.fetchVenueRanking.mockRejectedValue(new Error('réseau'));
    show(<AdminDashboardScreen navigation={nav()} />);
    expect(await screen.findByText('Classement indisponible')).toBeTruthy();
  });

  it('opens the other admin tools', async () => {
    const navigation = nav();
    show(<AdminDashboardScreen navigation={navigation} />);
    fireEvent.press(await screen.findByTestId('open-AdminVenues'));
    fireEvent.press(screen.getByTestId('open-AdminQr'));
    fireEvent.press(screen.getByTestId('open-AdminPrivacy'));
    expect(navigation.navigate.mock.calls.map((call) => call[0])).toEqual([
      'AdminVenues',
      'AdminQr',
      'AdminPrivacy',
    ]);
  });
});

describe('venues', () => {
  async function openForm() {
    show(<AdminVenuesScreen navigation={nav()} />);
    fireEvent.press(await screen.findByTestId('new-venue'));
  }

  it('creates a venue as a prospect with the chosen plan, then says what is next', async () => {
    mockSvc.createAdminVenue.mockResolvedValue('v9');
    await openForm();
    fireEvent.changeText(screen.getByTestId('venue-name'), 'Le Chai');
    fireEvent.press(screen.getByTestId('venue-city-guingamp'));
    fireEvent.press(screen.getByTestId('venue-plan-premium'));
    fireEvent.press(screen.getByTestId('save-venue'));
    await waitFor(() => expect(mockSvc.createAdminVenue).toHaveBeenCalledTimes(1));
    expect(mockSvc.createAdminVenue).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Le Chai',
        citySlug: 'guingamp',
        plan: 'premium',
        status: 'prospect',
        isPublished: false,
      }),
    );
    expect(await screen.findByText(/Lieu créé/)).toBeTruthy();
  });

  it('refuses an empty name before asking the server', async () => {
    await openForm();
    fireEvent.press(screen.getByTestId('save-venue'));
    expect(await screen.findByText('Le nom doit faire au moins 2 caractères.')).toBeTruthy();
    expect(mockSvc.createAdminVenue).not.toHaveBeenCalled();
  });

  it('says plainly when the venue exists but its details were not saved', async () => {
    mockSvc.createAdminVenue.mockRejectedValue(new PartialVenueSaveError('v9', new Error('x')));
    await openForm();
    fireEvent.changeText(screen.getByTestId('venue-name'), 'Le Chai');
    fireEvent.press(screen.getByTestId('save-venue'));
    expect(await screen.findByTestId('venue-failure')).toBeTruthy();
    expect(screen.getByText(/Le lieu est créé/)).toBeTruthy();
  });

  it('edits an existing venue with its current values', async () => {
    mockSvc.fetchAdminVenueRecords.mockResolvedValue([
      {
        id: 'v1',
        name: 'Le Chai',
        citySlug: 'saint-brieuc',
        slug: 'le-chai',
        plan: 'launch',
        isPublished: false,
        status: 'prospect',
        contactName: 'Marie',
        contactEmail: 'marie@example.test',
        contactPhone: '',
      },
    ]);
    mockSvc.updateAdminVenue.mockResolvedValue(undefined);
    show(<AdminVenuesScreen navigation={nav()} />);
    fireEvent.press(await screen.findByTestId('venue-le-chai'));
    expect(screen.getByTestId('venue-name').props.value).toBe('Le Chai');
    fireEvent.press(screen.getByTestId('venue-status-active'));
    fireEvent.press(screen.getByTestId('save-venue'));
    await waitFor(() => expect(mockSvc.updateAdminVenue).toHaveBeenCalledTimes(1));
    expect(mockSvc.updateAdminVenue).toHaveBeenCalledWith(
      'v1',
      expect.objectContaining({ status: 'active', contactEmail: 'marie@example.test' }),
    );
  });
});

describe('erasure on request', () => {
  const open = async () => {
    show(<AdminPrivacyScreen navigation={nav()} />);
    await screen.findByTestId('erase-email');
  };

  it('asks for a valid address and for confirmation before erasing', async () => {
    await open();
    fireEvent.press(screen.getByTestId('erase-ask'));
    expect(await screen.findByText(/adresse e-mail exacte/)).toBeTruthy();
    expect(mockSvc.anonymizePreregistration).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('erase-email'), 'lea@example.test');
    fireEvent.press(screen.getByTestId('erase-ask'));
    expect(mockSvc.anonymizePreregistration).not.toHaveBeenCalled();
    mockSvc.anonymizePreregistration.mockResolvedValue(true);
    fireEvent.press(await screen.findByTestId('erase-confirm'));
    await waitFor(() =>
      expect(mockSvc.anonymizePreregistration).toHaveBeenCalledWith('lea@example.test'),
    );
    expect(await screen.findByText(/Données effacées/)).toBeTruthy();
    expect(screen.getByTestId('erase-email').props.value).toBe('');
  });

  it('says when nobody has that address', async () => {
    mockSvc.anonymizePreregistration.mockResolvedValue(false);
    await open();
    fireEvent.changeText(screen.getByTestId('erase-email'), 'inconnu@example.test');
    fireEvent.press(screen.getByTestId('erase-ask'));
    fireEvent.press(await screen.findByTestId('erase-confirm'));
    expect(await screen.findByText('Aucune préinscription avec cette adresse.')).toBeTruthy();
  });
});

describe('partner figures', () => {
  it('shows only the totals of the partner’s own venue', async () => {
    mockSvc.fetchMyVenueStats.mockResolvedValue([
      figure({ venueId: 'mine', scans: 7, registrations: 3, validated: 2 }),
      figure({ venueId: 'other', scans: 900 }),
    ]);
    show(<MyFigures venueId='mine' />);
    expect((await screen.findByTestId('my-figures-scans')).props.children).toBe('7');
    expect(screen.getByText(/jamais qui a scanné ni où/)).toBeTruthy();
  });

  it('explains a venue that has not been scanned yet', async () => {
    mockSvc.fetchMyVenueStats.mockResolvedValue([]);
    show(<MyFigures venueId='mine' />);
    expect(await screen.findByText(/Aucun scan sur cette période/)).toBeTruthy();
  });

  it('asks for the period that is selected', async () => {
    mockSvc.fetchMyVenueStats.mockResolvedValue([]);
    show(<MyFigures venueId='mine' />);
    await screen.findByText(/Aucun scan/);
    fireEvent.press(screen.getByTestId('figures-period-all'));
    await waitFor(() =>
      expect(mockSvc.fetchMyVenueStats).toHaveBeenLastCalledWith({ from: undefined }),
    );
  });
});
