import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { VenueTeam } from '../src/components/admin/VenueTeam';

const mockTeam = {
  fetchVenueTeam: jest.fn(),
  addVenueTeamMember: jest.fn(),
  setVenueTeamRole: jest.fn(),
  removeVenueTeamMember: jest.fn(),
};

jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchVenueTeam: (...args: unknown[]) => mockTeam.fetchVenueTeam(...args),
  addVenueTeamMember: (...args: unknown[]) => mockTeam.addVenueTeamMember(...args),
  setVenueTeamRole: (...args: unknown[]) => mockTeam.setVenueTeamRole(...args),
  removeVenueTeamMember: (...args: unknown[]) => mockTeam.removeVenueTeamMember(...args),
}));
jest.mock('../src/lib/runtime', () => ({ isBackendEnabled: true, isDemoMode: false }));

const member = { userId: 'u1', firstName: 'Camille', email: 'camille@example.test', role: 'staff' };

function renderTeam() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <VenueTeam venueId='v1' />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockTeam.fetchVenueTeam.mockResolvedValue([member]);
  mockTeam.addVenueTeamMember.mockResolvedValue('added');
  mockTeam.setVenueTeamRole.mockResolvedValue(undefined);
  mockTeam.removeVenueTeamMember.mockResolvedValue(undefined);
});

describe('venue team (admin)', () => {
  it('lists the accounts and names a manager', async () => {
    renderTeam();
    expect(await screen.findByText('camille@example.test')).toBeTruthy();
    fireEvent.press(screen.getByTestId('team-role-u1'));
    await waitFor(() =>
      expect(mockTeam.setVenueTeamRole).toHaveBeenCalledWith('v1', 'u1', 'owner'),
    );
  });

  it('asks twice before removing an access', async () => {
    renderTeam();
    fireEvent.press(await screen.findByTestId('team-remove-u1'));
    expect(mockTeam.removeVenueTeamMember).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Confirmer le retrait'));
    await waitFor(() => expect(mockTeam.removeVenueTeamMember).toHaveBeenCalledWith('v1', 'u1'));
    expect(await screen.findByText('Accès retiré.')).toBeTruthy();
  });

  it('adds an existing account, and says when there is none', async () => {
    renderTeam();
    await screen.findByText('camille@example.test');
    fireEvent.press(screen.getByTestId('team-add'));
    expect(screen.getByText('Indique une adresse e-mail valide.')).toBeTruthy();
    expect(mockTeam.addVenueTeamMember).not.toHaveBeenCalled();
    mockTeam.addVenueTeamMember.mockResolvedValue('unknown_account');
    fireEvent.changeText(screen.getByTestId('team-email'), 'personne@example.test');
    fireEvent.press(screen.getByTestId('team-new-owner'));
    fireEvent.press(screen.getByTestId('team-add'));
    expect(await screen.findByText(/Aucun compte avec cette adresse/)).toBeTruthy();
    expect(mockTeam.addVenueTeamMember).toHaveBeenCalledWith(
      'v1',
      'personne@example.test',
      'owner',
    );
  });

  it('shows the server refusal instead of pretending', async () => {
    mockTeam.setVenueTeamRole.mockRejectedValue({
      code: '22023',
      message: 'a venue needs an owner',
    });
    renderTeam();
    fireEvent.press(await screen.findByTestId('team-role-u1'));
    expect(await screen.findByTestId('team-notice')).toBeTruthy();
    expect(screen.queryByText('Accès retiré.')).toBeNull();
  });
});
