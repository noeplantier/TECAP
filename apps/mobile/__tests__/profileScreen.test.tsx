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
  fetchMyVenue: jest.fn(),
  isPlatformAdmin: jest.fn(),
  setPhotoCaption: jest.fn(),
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
  fetchMyVenue: (...a: unknown[]) => mock.fetchMyVenue(...a),
  isPlatformAdmin: (...a: unknown[]) => mock.isPlatformAdmin(...a),
  setPhotoCaption: (...a: unknown[]) => mock.setPhotoCaption(...a),
  fetchLaunchAreas: () => Promise.resolve([]),
  fetchPointsOfInterest: () =>
    Promise.resolve([{ id: 'p', name: 'Le Chai', city_slug: 'saint-brieuc', category: 'bar' }]),
  fetchHotspots: () => Promise.resolve([]),
  fetchMyVisitedPlaces: () => Promise.resolve([]),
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
async function openForm() {
  fireEvent.press(await screen.findByTestId('edit-profile'));
}
async function chooseOption(dropdown: string, value: string) {
  fireEvent.press(await screen.findByTestId(dropdown));
  fireEvent.press(screen.getByTestId(`${dropdown}-option-${value}`));
}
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
  mock.fetchMyVenue.mockResolvedValue(null);
  mock.isPlatformAdmin.mockResolvedValue(false);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('ProfileScreen — richer profile', () => {
  it('saves the new fields chosen in the form, and only those', async () => {
    mock.updateOwnProfile.mockResolvedValue(profile);
    renderProfile();
    await openForm();
    fireEvent.changeText(screen.getByLabelText('Dans la vie'), 'Architecte');
    await chooseOption('edit-outing', 'Concert');
    fireEvent.press(screen.getByTestId('edit-interests'));
    fireEvent.press(screen.getByTestId('edit-interests-option-Surf'));
    fireEvent.press(screen.getByTestId('edit-interests-done'));
    fireEvent.press(await screen.findByTestId('edit-places'));
    fireEvent.press(await screen.findByTestId('edit-places-option-Le Chai'));
    fireEvent.press(screen.getByTestId('edit-places-done'));
    fireEvent.press(screen.getByText('Enregistrer'));
    await waitFor(() =>
      expect(mock.updateOwnProfile).toHaveBeenCalledWith({
        occupation: 'Architecte',
        favorite_outing: 'Concert',
        interests: ['Surf'],
        favorite_places: ['Le Chai'],
      }),
    );
  });

  it('saves a photo caption for that photo', async () => {
    mock.fetchOwnGallery.mockResolvedValue({
      avatarPath: 'me/a.jpg',
      photos: [{ path: 'me/a.jpg', url: 'https://x/a.jpg', isMain: true, caption: '' }],
    });
    mock.setPhotoCaption.mockResolvedValue(undefined);
    renderProfile();
    fireEvent.changeText(await screen.findByLabelText('Légende de la photo 1'), 'En mer');
    fireEvent.press(screen.getByText('Enregistrer la légende'));
    await waitFor(() => expect(mock.setPhotoCaption).toHaveBeenCalledWith('me/a.jpg', 'En mer'));
  });
});

describe('ProfileScreen — TÉCAP PRO entry', () => {
  it('is absent for a regular user', async () => {
    renderProfile();
    expect(await screen.findByText('Camille, 31')).toBeTruthy();
    expect(screen.queryByTestId('open-pro')).toBeNull();
  });

  it('opens the partner area for someone attached to a venue', async () => {
    mock.fetchMyVenue.mockResolvedValue({ id: 'v1', name: 'Le Chai' });
    const navigate = jest.fn();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
    });
    clients.push(client);
    render(
      <QueryClientProvider client={client}>
        <ProfileScreen navigation={{ navigate }} />
      </QueryClientProvider>,
    );
    fireEvent.press(await screen.findByTestId('open-pro'));
    expect(navigate).toHaveBeenCalledWith('ProHome');
    expect(screen.getByText('Le Chai · espace partenaire')).toBeTruthy();
  });
});

describe('ProfileScreen (backend)', () => {
  it('shows the real profile without a progress bar, and the preview of what others see', async () => {
    renderProfile();
    expect(await screen.findByText('Camille, 31')).toBeTruthy();
    expect(screen.queryByText(/Profil à|Profil complet/)).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
    fireEvent.press(screen.getByText('Voir mon profil comme les autres'));
    expect(await screen.findByText('Aperçu de ton profil')).toBeTruthy();
    expect(screen.getByText(/Jamais ta date de naissance, ton email ni ta position/)).toBeTruthy();
  });

  it('saves the form with only the changed field and clears the draft only once the server confirmed', async () => {
    mock.updateOwnProfile.mockResolvedValue({ ...profile, first_name: 'Cam' });
    renderProfile();
    await openForm();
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
    await openForm();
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
    await openForm();
    fireEvent.changeText(screen.getByLabelText('Prénom'), 'Brouillon');
    first.unmount();
    renderProfile();
    expect(await screen.findByDisplayValue('Brouillon')).toBeTruthy();
    expect(screen.getByText('Modifications non enregistrées')).toBeTruthy();
  });

  it('refuses an empty first name without calling the server', async () => {
    renderProfile();
    await openForm();
    fireEvent.changeText(screen.getByLabelText('Prénom'), '   ');
    fireEvent.press(screen.getByText('Enregistrer'));
    expect(await screen.findByText('Le prénom ne peut pas être vide.')).toBeTruthy();
    expect(mock.updateOwnProfile).not.toHaveBeenCalled();
  });

  it('says so when a dropdown choice could not be saved, and keeps the form open', async () => {
    mock.updateOwnProfile.mockRejectedValue(new TypeError('Network request failed'));
    renderProfile();
    await openForm();
    await chooseOption('edit-seeking', 'men');
    fireEvent.press(screen.getByText('Enregistrer'));
    expect(await screen.findByText(/Ton changement n’a pas été enregistré/)).toBeTruthy();
    expect(mock.updateOwnProfile).toHaveBeenCalledWith({ seeking: 'men' });
    expect(screen.getByTestId('edit-profile-form')).toBeTruthy();
    expect(screen.getByText('Réessayer')).toBeTruthy();
  });

  it('discards the edits on cancel', async () => {
    renderProfile();
    await openForm();
    fireEvent.changeText(screen.getByLabelText('Prénom'), 'Autre');
    fireEvent.press(screen.getByText('Annuler'));
    expect(screen.queryByTestId('edit-profile-form')).toBeNull();
    expect(useProfileDrafts.getState().drafts.first_name).toBeUndefined();
    expect(mock.updateOwnProfile).not.toHaveBeenCalled();
    expect(screen.getByText('Camille, 31')).toBeTruthy();
  });

  it('saves several changed fields in one request', async () => {
    mock.updateOwnProfile.mockResolvedValue(profile);
    renderProfile();
    await openForm();
    await chooseOption('edit-gender', 'non_binary');
    fireEvent.changeText(screen.getByLabelText('Présentation'), 'Court et bon.');
    fireEvent.press(screen.getByText('Enregistrer'));
    await waitFor(() =>
      expect(mock.updateOwnProfile).toHaveBeenCalledWith({
        bio: 'Court et bon.',
        gender: 'non_binary',
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('edit-profile-form')).toBeNull());
  });

  it('saves the zone with its slug so discovery keeps matching', async () => {
    mock.updateOwnProfile.mockResolvedValue({ ...profile, city: 'Guingamp' });
    renderProfile();
    await openForm();
    await chooseOption('edit-zone', 'guingamp');
    fireEvent.press(screen.getByText('Enregistrer'));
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
    fireEvent.press(await screen.findByLabelText('Visibilité et confidentialité'));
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

describe('ProfileScreen — admin door', () => {
  it('shows the QR tools to a TÉCAP admin only', async () => {
    mock.isPlatformAdmin.mockResolvedValue(true);
    renderProfile();
    expect(await screen.findByTestId('open-admin-qr')).toBeTruthy();
    screen.unmount();

    mock.isPlatformAdmin.mockResolvedValue(false);
    renderProfile();
    await screen.findByTestId('edit-profile');
    await waitFor(() => expect(mock.isPlatformAdmin).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('open-admin-qr')).toBeNull();
  });

  it('hides it when the check fails, instead of guessing', async () => {
    mock.isPlatformAdmin.mockRejectedValue(new TypeError('Network request failed'));
    renderProfile();
    await screen.findByTestId('edit-profile');
    await waitFor(() => expect(mock.isPlatformAdmin).toHaveBeenCalled());
    expect(screen.queryByTestId('open-admin-qr')).toBeNull();
  });
});
