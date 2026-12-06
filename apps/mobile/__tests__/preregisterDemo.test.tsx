import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ConfirmEmailScreen } from '../src/screens/ConfirmEmailScreen';
import { PreregisterScreen } from '../src/screens/PreregisterScreen';

// No mock of the runtime: the test environment has no server, so this is demo mode.
const clients: QueryClient[] = [];
function renderIn(node: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('pre-registration (demo, no server)', () => {
  it('is labelled as a preview, never claims to have saved anything', async () => {
    renderIn(<PreregisterScreen route={{ params: { code: 'a1b2c3d4e5f6' } }} />);
    expect(screen.getByTestId('demo-notice')).toBeTruthy();
    fireEvent.changeText(await screen.findByLabelText('Ton prénom'), 'Léa');
    fireEvent.changeText(screen.getByLabelText('Ton âge'), '24');
    fireEvent.changeText(screen.getByLabelText('Ton email'), 'lea@example.test');
    fireEvent.press(screen.getByTestId('consent-terms'));
    fireEvent.press(screen.getByTestId('submit'));
    expect(await screen.findByTestId('done-created')).toBeTruthy();
    expect(screen.getByText(/Aperçu : rien n’a été enregistré/)).toBeTruthy();
    expect(screen.queryByText(/est enregistrée/)).toBeNull();
    expect(screen.queryByText(/On te dit quand/)).toBeNull();
  });

  it('does not invent a venue name', async () => {
    renderIn(<PreregisterScreen route={{ params: { code: 'a1b2c3d4e5f6' } }} />);
    expect(await screen.findByText('un QR TÉCAP')).toBeTruthy();
  });

  it('the confirmation page says nothing was confirmed', async () => {
    renderIn(<ConfirmEmailScreen route={{ params: { token: 'x' } }} />);
    expect(screen.getByTestId('demo-notice')).toBeTruthy();
    fireEvent.press(screen.getByTestId('confirm-button'));
    expect(await screen.findByText(/Rien n’a été confirmé/)).toBeTruthy();
  });
});

describe('web routes', () => {
  const navigator = readFileSync(
    join(__dirname, '..', 'src', 'navigation', 'AppNavigator.tsx'),
    'utf8',
  );

  it('opens the QR landing, the plain sign-up and the confirmation link by URL', () => {
    expect(navigator).toMatch(/JoinScan: 'j\/:code'/);
    expect(navigator).toMatch(/Preregister: 'preinscription'/);
    expect(navigator).toMatch(/ConfirmEmail: 'confirm\/:token'/);
  });

  it('makes them reachable signed out, with no sign-in in front', () => {
    const open = navigator.slice(navigator.indexOf("name='ZoneWaitlist'"));
    const beforeSignedInOnly = open.slice(0, open.indexOf('{isSignedIn && isBackendEnabled'));
    for (const name of ['JoinScan', 'Preregister', 'ConfirmEmail']) {
      expect(beforeSignedInOnly).toContain(`name='${name}'`);
    }
  });
});
