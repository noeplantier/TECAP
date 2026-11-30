import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProfileScreen } from '../src/screens/ProfileScreen';
import { useAppStore } from '../src/state/useAppStore';
import { useProfileDrafts } from '../src/state/useProfileDrafts';

const mock = {
  fetchOwnProfile: jest.fn(),
  updateOwnProfile: jest.fn(),
  fetchOwnGallery: jest.fn(),
  fetchBlockedProfiles: jest.fn(),
  unblockProfile: jest.fn(),
  deleteOwnAccount: jest.fn(),
};
jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchOwnProfile: (...a: unknown[]) => mock.fetchOwnProfile(...a),
  updateOwnProfile: (...a: unknown[]) => mock.updateOwnProfile(...a),
  fetchOwnGallery: (...a: unknown[]) => mock.fetchOwnGallery(...a),
  fetchBlockedProfiles: (...a: unknown[]) => mock.fetchBlockedProfiles(...a),
  unblockProfile: (...a: unknown[]) => mock.unblockProfile(...a),
  deleteOwnAccount: (...a: unknown[]) => mock.deleteOwnAccount(...a),
}));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));

const profile = {
  first_name: 'Camille',
  city: 'Saint-Brieuc',
  bio: 'Surf et cuisine.',
  seeking: 'both',
  gender: 'woman',
  discover_visible: true,
  birth_date: '1995-05-05',
  avatar_path: null,
};
const clients: QueryClient[] = [];
function renderProfile() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <ProfileScreen navigation={{ navigate: jest.fn() }} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  useProfileDrafts.getState().clearAll();
  useAppStore.getState().resetDemo();
  mock.fetchOwnProfile.mockResolvedValue(profile);
  mock.fetchOwnGallery.mockResolvedValue({ avatarPath: null, photos: [] });
  mock.fetchBlockedProfiles.mockResolvedValue([]);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('ProfileScreen (backend)', () => {
  it('shows the real profile, what is missing, and the preview of what others see', async () => {
    renderProfile();
    expect(await screen.findByText('Camille, 31')).toBeTruthy();
    expect(screen.getByText(/il manque une photo/)).toBeTruthy();
    fireEvent.press(screen.getByText('Voir mon profil comme les autres'));
    expect(await screen.findByText('Aperçu de ton profil')).toBeTruthy();
    expect(screen.getByText(/Jamais ta date de naissance, ton email ni ta position/)).toBeTruthy();
  });

  it('saves a text field inline and clears the draft only once the server confirmed', async () => {
    mock.updateOwnProfile.mockResolvedValue({ ...profile, first_name: 'Cam' });
    renderProfile();
    fireEvent.press(await screen.findByLabelText('Modifier prénom'));
    fireEvent.changeText(screen.getByLabelText('Prénom'), 'Cam');
    fireEvent.press(screen.getByText('Enregistrer'));
    await waitFor(() => expect(mock.updateOwnProfile).toHaveBeenCalledWith({ first_name: 'Cam' }));
    await waitFor(() => expect(useProfileDrafts.getState().drafts.first_name).toBeUndefined());
  });

  it('never loses what was typed when the network fails, and retries without retyping', async () => {
    mock.updateOwnProfile
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce({ ...profile, bio: 'Nouvelle bio' });
    renderProfile();
    fireEvent.press(await screen.findByLabelText('Modifier présentation'));
    fireEvent.changeText(screen.getByLabelText('Présentation'), 'Nouvelle bio');
    fireEvent.press(screen.getByText('Enregistrer'));
    expect(await screen.findByText(/Ton changement n’a pas été enregistré/)).toBeTruthy();
    expect(screen.getByDisplayValue('Nouvelle bio')).toBeTruthy();
    expect(useProfileDrafts.getState().drafts.bio).toBe('Nouvelle bio');
    fireEvent.press(screen.getByText('Réessayer'));
    await waitFor(() => expect(mock.updateOwnProfile).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(useProfileDrafts.getState().drafts.bio).toBeUndefined());
  });

  it('keeps an unsaved draft when the person leaves and comes back', async () => {
    const first = renderProfile();
    fireEvent.press(await screen.findByLabelText('Modifier prénom'));
    fireEvent.changeText(screen.getByLabelText('Prénom'), 'Brouillon');
    first.unmount();
    renderProfile();
    expect(await screen.findByDisplayValue('Brouillon')).toBeTruthy();
    expect(screen.getByText('Brouillon non enregistré')).toBeTruthy();
  });

  it('refuses an empty first name without calling the server', async () => {
    renderProfile();
    fireEvent.press(await screen.findByLabelText('Modifier prénom'));
    fireEvent.changeText(screen.getByLabelText('Prénom'), '   ');
    fireEvent.press(screen.getByText('Enregistrer'));
    expect(await screen.findByText('Le prénom ne peut pas être vide.')).toBeTruthy();
    expect(mock.updateOwnProfile).not.toHaveBeenCalled();
  });

  it('puts a choice back and says so when it could not be saved', async () => {
    mock.updateOwnProfile.mockRejectedValue(new TypeError('Network request failed'));
    renderProfile();
    fireEvent.press(await screen.findByText('Hommes'));
    expect(await screen.findByText(/Ton changement n’a pas été enregistré/)).toBeTruthy();
    expect(screen.getByText('Les deux').props.children).toBe('Les deux');
  });

  it('saves the zone with its slug so discovery keeps matching', async () => {
    mock.updateOwnProfile.mockResolvedValue({ ...profile, city: 'Guingamp' });
    renderProfile();
    fireEvent.press(await screen.findByText('Guingamp'));
    await waitFor(() =>
      expect(mock.updateOwnProfile).toHaveBeenCalledWith({
        city: 'Guingamp',
        city_slug: 'guingamp',
      }),
    );
  });

  it('lists blocked people and unblocks only after the server confirmed', async () => {
    mock.fetchBlockedProfiles.mockResolvedValue([
      { profileId: 'p9', firstName: 'Théo', blockedAt: '2026-11-01T10:00:00Z' },
    ]);
    mock.unblockProfile.mockRejectedValueOnce(new TypeError('Network request failed'));
    renderProfile();
    fireEvent.press(await screen.findByLabelText('Débloquer Théo'));
    expect(await screen.findByText(/La personne est toujours bloquée/)).toBeTruthy();
    expect(screen.getByText('Théo')).toBeTruthy();
  });

  it('asks for the typed word before deleting the account, and reports a failure honestly', async () => {
    mock.deleteOwnAccount.mockRejectedValue(new TypeError('Network request failed'));
    renderProfile();
    fireEvent.press(await screen.findByText('Supprimer mon compte'));
    const confirm = screen.getByText('Supprimer définitivement');
    fireEvent.press(confirm);
    expect(mock.deleteOwnAccount).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText('Écris SUPPRIMER pour confirmer'), 'supprimer');
    fireEvent.press(screen.getByText('Supprimer définitivement'));
    await waitFor(() => expect(mock.deleteOwnAccount).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/ton compte existe peut-être encore/)).toBeTruthy();
  });
});
