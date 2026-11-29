import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { AuthScreen } from '../src/screens/AuthScreen';
import { ZoneWaitlistScreen } from '../src/screens/CommunityScreens';

const clients: QueryClient[] = [];
function renderWaitlist() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <ZoneWaitlistScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
  jest.restoreAllMocks();
});

describe('ZoneWaitlistScreen (demo)', () => {
  it('offers the pilot zones, never Rennes', () => {
    renderWaitlist();
    expect(screen.getAllByText('Saint-Brieuc').length).toBeGreaterThan(0);
    expect(screen.getByText('Guingamp')).toBeTruthy();
    expect(screen.queryByText(/rennes|rennais/i)).toBeNull();
    expect(screen.getByText(/VILLES PILOTES · SAINT-BRIEUC ET GUINGAMP/)).toBeTruthy();
  });

  it('follows the chosen zone in its title, counter and consent', () => {
    renderWaitlist();
    fireEvent.press(screen.getByText('Guingamp'));
    expect(screen.getByText(/Guingamp\s*va se capter/)).toBeTruthy();
    expect(screen.getByText('DÉBLOQUE TÉCAP À GUINGAMP')).toBeTruthy();
    expect(screen.getByText(/lancement de TÉCAP à\s*Guingamp/)).toBeTruthy();
    expect(screen.getByText(/Aperçu démo/)).toBeTruthy();
  });

  it('asks for complete, adult, consenting details', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderWaitlist();
    fireEvent.press(screen.getByText('Je rejoins la liste ↗'));
    expect(alert).toHaveBeenCalledWith('Presque prêt·e', expect.stringContaining('18 ans'));
    fireEvent.changeText(screen.getByLabelText('Ton prénom'), 'Léa');
    fireEvent.changeText(screen.getByLabelText('Ton âge'), '17');
    fireEvent.changeText(screen.getByLabelText('Ton email'), 'lea@example.test');
    fireEvent.press(screen.getByRole('checkbox'));
    fireEvent.press(screen.getByText('Je rejoins la liste ↗'));
    expect(alert).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Tu es sur la liste !')).toBeNull();
  });

  it('confirms a valid sign-up in the demo', () => {
    renderWaitlist();
    fireEvent.press(screen.getByText('Guingamp'));
    fireEvent.changeText(screen.getByLabelText('Ton prénom'), 'Léa');
    fireEvent.changeText(screen.getByLabelText('Ton âge'), '25');
    fireEvent.changeText(screen.getByLabelText('Ton email'), 'lea@example.test');
    fireEvent.press(screen.getByRole('checkbox'));
    fireEvent.press(screen.getByText('Je rejoins la liste ↗'));
    expect(screen.getByText('Tu es sur la liste !')).toBeTruthy();
    expect(screen.getByText('GUINGAMP · #0375')).toBeTruthy();
  });
});

describe('sign-in screen', () => {
  it('invites people from any closed zone instead of naming one city', () => {
    render(<AuthScreen navigation={{ navigate: jest.fn() }} />);
    expect(screen.getByText(/Ta ville n’est pas encore ouverte/)).toBeTruthy();
    expect(screen.queryByText(/rennes/i)).toBeNull();
  });
});
