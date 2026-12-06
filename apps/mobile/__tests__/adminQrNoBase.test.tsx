import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AdminQrScreen } from '../src/screens/AdminQrScreen';

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
// No EXPO_PUBLIC_QR_BASE_URL: the domain of the codes is unknown.
jest.mock('../src/lib/qr', () => ({ ...jest.requireActual('../src/lib/qr'), qrBase: null }));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  isPlatformAdmin: async () => true,
  fetchAdminVenues: async () => [
    { id: 'v1', name: 'Le Chai', citySlug: 'saint-brieuc', slug: 'le-chai' },
  ],
  fetchQrLinks: async () => [
    {
      id: 'l1',
      venueId: 'v1',
      venueName: 'Le Chai',
      code: 'a1b2c3d4e5f6',
      support: 'coaster',
      isActive: true,
      revokedAt: null,
      createdAt: '2026-12-01T10:00:00Z',
      scans: 0,
      registrations: 0,
      validated: 0,
    },
  ],
}));

it('refuses to preview, save or print without a configured domain', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <AdminQrScreen />
    </QueryClientProvider>,
  );
  fireEvent.press(await screen.findByTestId('venue-picker'));
  fireEvent.press(screen.getByTestId('venue-picker-option-v1'));
  expect(await screen.findByTestId('qr-base-missing')).toBeTruthy();
  expect(screen.getByText(/EXPO_PUBLIC_QR_BASE_URL/)).toBeTruthy();
  expect(await screen.findByTestId('link-a1b2c3d4e5f6')).toBeTruthy();
  for (const id of ['toggle', 'svg', 'png', 'print']) {
    expect(screen.queryByTestId(`${id}-a1b2c3d4e5f6`)).toBeNull();
  }
  client.clear();
});
