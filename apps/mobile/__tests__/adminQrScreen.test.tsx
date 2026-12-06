import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AdminQrScreen } from '../src/screens/AdminQrScreen';

const mockSvc = {
  isPlatformAdmin: jest.fn(),
  fetchAdminVenues: jest.fn(),
  fetchQrLinks: jest.fn(),
  createQrLink: jest.fn(),
  revokeQrLink: jest.fn(),
  regenerateQrLink: jest.fn(),
};
const mockExport = { svg: jest.fn(), png: jest.fn(), print: jest.fn() };

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  isPlatformAdmin: (...a: unknown[]) => mockSvc.isPlatformAdmin(...a),
  fetchAdminVenues: (...a: unknown[]) => mockSvc.fetchAdminVenues(...a),
  fetchQrLinks: (...a: unknown[]) => mockSvc.fetchQrLinks(...a),
  createQrLink: (...a: unknown[]) => mockSvc.createQrLink(...a),
  revokeQrLink: (...a: unknown[]) => mockSvc.revokeQrLink(...a),
  regenerateQrLink: (...a: unknown[]) => mockSvc.regenerateQrLink(...a),
}));
jest.mock('../src/lib/qr', () => ({
  ...jest.requireActual('../src/lib/qr'),
  qrBase: 'https://tecap.example',
  qrPng: async () => 'data:image/png;base64,AAAA',
}));
jest.mock('../src/lib/qrExport', () => ({
  canExportFiles: () => true,
  downloadSvg: (...a: unknown[]) => mockExport.svg(...a),
  downloadDataUrl: (...a: unknown[]) => mockExport.png(...a),
  printHtml: (...a: unknown[]) => mockExport.print(...a),
}));

const A = 'a1b2c3d4e5f6';
const B = 'b1b2c3d4e5f6';
const venue = { id: 'v1', name: 'Le Chai', citySlug: 'saint-brieuc', slug: 'le-chai' };
const link = (over: Record<string, unknown> = {}) => ({
  id: 'l1',
  venueId: 'v1',
  venueName: 'Le Chai',
  code: A,
  support: 'coaster',
  isActive: true,
  revokedAt: null,
  createdAt: '2026-12-01T10:00:00Z',
  scans: 12,
  registrations: 3,
  validated: 2,
  ...over,
});
const clients: QueryClient[] = [];
async function openVenue() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  render(
    <QueryClientProvider client={client}>
      <AdminQrScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />
    </QueryClientProvider>,
  );
  fireEvent.press(await screen.findByTestId('venue-picker'));
  fireEvent.press(screen.getByTestId('venue-picker-option-v1'));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSvc.isPlatformAdmin.mockResolvedValue(true);
  mockSvc.fetchAdminVenues.mockResolvedValue([venue]);
  mockSvc.fetchQrLinks.mockResolvedValue([link()]);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('admin QR screen', () => {
  it('stays closed to everyone but a TÉCAP admin, and asks the server for nothing else', async () => {
    mockSvc.isPlatformAdmin.mockResolvedValue(false);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    clients.push(client);
    render(
      <QueryClientProvider client={client}>
        <AdminQrScreen />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Réservé à l’équipe TÉCAP')).toBeTruthy();
    expect(mockSvc.fetchAdminVenues).not.toHaveBeenCalled();
    expect(screen.queryByTestId('venue-picker')).toBeNull();
  });

  it('shows the domain the codes open, so it can be checked before printing', async () => {
    await openVenue();
    expect(await screen.findByText(/Les codes ouvrent https:\/\/tecap\.example\/j\//)).toBeTruthy();
  });

  it('lists the codes with counts only, never a person', async () => {
    mockSvc.fetchQrLinks.mockResolvedValue([
      link(),
      link({
        id: 'l2',
        code: B,
        support: 'poster',
        isActive: false,
        scans: 4,
        registrations: 1,
        validated: 0,
      }),
    ]);
    await openVenue();
    expect(await screen.findByText(/12 scans · 3 préinscriptions · 2 validées/)).toBeTruthy();
    expect(screen.getByText(/4 scans · 1 préinscription · 0 validée$/)).toBeTruthy();
    expect(screen.getByText(`https://tecap.example/j/${A}`)).toBeTruthy();
    expect(screen.getByText('Actif')).toBeTruthy();
    expect(screen.getByText('Révoqué')).toBeTruthy();
    expect(mockSvc.fetchQrLinks).toHaveBeenCalledWith('v1');
  });

  it('previews the code of an active link, and offers no export for a revoked one', async () => {
    mockSvc.fetchQrLinks.mockResolvedValue([
      link(),
      link({ id: 'l2', code: B, support: 'poster', isActive: false }),
    ]);
    await openVenue();
    fireEvent.press(await screen.findByTestId(`toggle-${A}`));
    expect(screen.getByTestId('qr-preview')).toBeTruthy();
    expect(screen.queryByTestId(`svg-${B}`)).toBeNull();
    expect(screen.queryByTestId(`print-${B}`)).toBeNull();
    expect(screen.queryByTestId(`revoke-${B}`)).toBeNull();
    expect(screen.getByTestId(`regenerate-${B}`)).toBeTruthy();
  });

  it('creates a code for the chosen support', async () => {
    mockSvc.createQrLink.mockResolvedValue(B);
    await openVenue();
    fireEvent.press(await screen.findByRole('radio', { name: 'Affiche A4' }));
    fireEvent.press(screen.getByTestId('create-code'));
    await waitFor(() => expect(mockSvc.createQrLink).toHaveBeenCalledWith('v1', 'poster'));
    expect(await screen.findByText('Code créé.')).toBeTruthy();
  });

  it('saves the SVG and the PNG under a name that says venue, support and code', async () => {
    await openVenue();
    fireEvent.press(await screen.findByTestId(`svg-${A}`));
    expect(mockExport.svg).toHaveBeenCalledWith(
      `tecap-qr-le-chai-coaster-${A}.svg`,
      expect.stringContaining('<svg xmlns='),
    );
    fireEvent.press(screen.getByTestId(`png-${A}`));
    await waitFor(() =>
      expect(mockExport.png).toHaveBeenCalledWith(
        `tecap-qr-le-chai-coaster-${A}.png`,
        'data:image/png;base64,AAAA',
      ),
    );
  });

  it('prints the sheet of the support with the venue and the address', async () => {
    mockExport.print.mockReturnValue(true);
    await openVenue();
    fireEvent.press(await screen.findByTestId(`print-${A}`));
    const html = mockExport.print.mock.calls[0]![0] as string;
    expect(html).toContain('size: 95mm 95mm');
    expect(html).toContain('Le Chai');
    expect(html).toContain(`tecap.example/j/${A}`);
  });

  it('says so when the browser blocks the sheet', async () => {
    mockExport.print.mockReturnValue(false);
    await openVenue();
    fireEvent.press(await screen.findByTestId(`print-${A}`));
    expect(await screen.findByText(/bloqué l’ouverture de la planche/)).toBeTruthy();
  });

  it('asks before revoking, explains what stays, and does nothing on cancel', async () => {
    mockSvc.revokeQrLink.mockResolvedValue(undefined);
    await openVenue();
    fireEvent.press(await screen.findByTestId(`revoke-${A}`));
    expect(screen.getByText('Révoquer ce code ?')).toBeTruthy();
    expect(screen.getByText(/restent comptés/)).toBeTruthy();
    fireEvent.press(screen.getByText('Annuler'));
    expect(mockSvc.revokeQrLink).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId(`revoke-${A}`));
    fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(mockSvc.revokeQrLink).toHaveBeenCalledWith('l1'));
    expect(await screen.findByText(/Code révoqué/)).toBeTruthy();
  });

  it('replaces a code after confirmation, and says the support must be reprinted', async () => {
    mockSvc.regenerateQrLink.mockResolvedValue(B);
    await openVenue();
    fireEvent.press(await screen.findByTestId(`regenerate-${A}`));
    expect(screen.getByText('Remplacer ce code ?')).toBeTruthy();
    expect(screen.getByText(/réimprimer le support/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(mockSvc.regenerateQrLink).toHaveBeenCalledWith('l1'));
    expect(await screen.findByText(/Remplace le support imprimé/)).toBeTruthy();
  });

  it('shows what the server refused, in plain French', async () => {
    mockSvc.createQrLink.mockRejectedValue({ code: '42501', message: 'admin only' });
    await openVenue();
    fireEvent.press(await screen.findByTestId('create-code'));
    expect(await screen.findByText(/n’est pas autorisée/)).toBeTruthy();
  });

  it('offers a retry instead of a blank list when the codes cannot be loaded', async () => {
    mockSvc.fetchQrLinks.mockRejectedValueOnce(new TypeError('Network request failed'));
    await openVenue();
    expect(await screen.findByText('Codes indisponibles')).toBeTruthy();
    fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByText(/12 scans/)).toBeTruthy();
  });
});
