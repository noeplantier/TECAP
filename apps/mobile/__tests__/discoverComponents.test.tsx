import { fireEvent, render, screen } from '@testing-library/react-native';
import { FiltersSheet } from '../src/components/discover/FiltersSheet';
import { NoMoreProfiles } from '../src/components/discover/NoMoreProfiles';
import { ProfileCard } from '../src/components/discover/ProfileCard';
import { formatResetTime, QuotaBanner } from '../src/components/discover/QuotaBanner';
import { SkeletonCard } from '../src/components/discover/SkeletonCard';
import { DEFAULT_DISCOVER_FILTERS } from '../src/lib/discoveryFilters';
import type { DemoProfile } from '../src/lib/demo';

const profile = (overrides: Partial<DemoProfile> = {}): DemoProfile =>
  ({
    id: 'p1',
    name: 'Léa',
    age: 27,
    city: 'Saint-Brieuc',
    gender: 'femme',
    seeking: 'both',
    bio: 'Surf et cuisine.',
    interests: [],
    tags: ['bar'],
    distance: 'moins de 5 km',
    photo: 'https://img.example/lea.jpg',
    gallery: [],
    willMatchOnLike: false,
    ...overrides,
  }) as DemoProfile;

describe('ProfileCard', () => {
  it('shows name, age, city and the evening status when it is shared', () => {
    render(<ProfileCard profile={profile({ status: 'bar · Le Chai' })} />);
    expect(screen.getByText('Léa, 27')).toBeTruthy();
    expect(screen.getByText(/Saint-Brieuc · moins de 5 km/)).toBeTruthy();
    expect(screen.getByText('bar · Le Chai')).toBeTruthy();
  });

  it('shows no status chip when none is shared', () => {
    render(<ProfileCard profile={profile()} />);
    expect(screen.queryByText(/Le Chai/)).toBeNull();
  });

  it('falls back to the initial when there is no photo', () => {
    render(<ProfileCard profile={profile({ photo: '' })} />);
    expect(screen.getByTestId('profile-card-no-photo')).toBeTruthy();
    expect(screen.getByText('L')).toBeTruthy();
  });
});

describe('NoMoreProfiles', () => {
  const handlers = () => ({
    onRefresh: jest.fn(),
    onEditFilters: jest.fn(),
    onOpenOutings: jest.fn(),
  });

  it('offers refresh and the evening, and only offers filters when some are active', () => {
    const h = handlers();
    const { rerender } = render(<NoMoreProfiles filtersActive={false} refreshing={false} {...h} />);
    expect(screen.queryByText('Modifier mes filtres')).toBeNull();
    fireEvent.press(screen.getByText('Actualiser'));
    fireEvent.press(screen.getByText('Qui sort ce soir ?'));
    expect(h.onRefresh).toHaveBeenCalledTimes(1);
    expect(h.onOpenOutings).toHaveBeenCalledTimes(1);
    rerender(<NoMoreProfiles filtersActive refreshing={false} {...h} />);
    fireEvent.press(screen.getByText('Modifier mes filtres'));
    expect(h.onEditFilters).toHaveBeenCalledTimes(1);
  });

  it('does not allow a second refresh while one is running', () => {
    const h = handlers();
    render(<NoMoreProfiles filtersActive={false} refreshing {...h} />);
    fireEvent.press(screen.getByText('Actualisation…'));
    expect(h.onRefresh).not.toHaveBeenCalled();
  });
});

describe('QuotaBanner', () => {
  it('says the free likes are used, that dislikes stay free, and when a slot frees up', () => {
    render(<QuotaBanner resetsAt='2026-11-29T20:30:00.000Z' onOpenShop={jest.fn()} />);
    expect(screen.getByText('Tes 25 likes gratuits sont utilisés')).toBeTruthy();
    expect(screen.getByText(/c’est gratuit/)).toBeTruthy();
    expect(screen.getByText(/Un nouveau like sera possible vers/)).toBeTruthy();
  });

  it('formats the reset time and rejects invalid dates', () => {
    expect(formatResetTime(null)).toBeNull();
    expect(formatResetTime('not a date')).toBeNull();
    expect(formatResetTime('2026-11-29T20:30:00.000Z')).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe('SkeletonCard', () => {
  it('announces loading to assistive technology', () => {
    render(<SkeletonCard />);
    expect(screen.getByLabelText('Chargement des profils')).toBeTruthy();
  });
});

describe('FiltersSheet', () => {
  it('applies the edited ages and distance', () => {
    const onApply = jest.fn();
    render(
      <FiltersSheet
        visible
        filters={DEFAULT_DISCOVER_FILTERS}
        distanceAvailable
        onApply={onApply}
        onClose={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByLabelText('Âge minimum : augmenter'));
    fireEvent.press(screen.getByLabelText('Âge minimum : augmenter'));
    fireEvent.press(screen.getByText('10 km'));
    fireEvent.press(screen.getByText('Appliquer'));
    expect(onApply).toHaveBeenCalledWith({ minAge: 20, maxAge: 99, maxDistanceKm: 10 });
  });

  it('disables the distance choices until a position was shared, and says why', () => {
    const onApply = jest.fn();
    render(
      <FiltersSheet
        visible
        filters={DEFAULT_DISCOVER_FILTERS}
        distanceAvailable={false}
        onApply={onApply}
        onClose={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByText('10 km'));
    fireEvent.press(screen.getByText('Appliquer'));
    expect(onApply).toHaveBeenCalledWith(DEFAULT_DISCOVER_FILTERS);
    expect(screen.getByText(/Partage ta position approximative/)).toBeTruthy();
  });

  it('resets to the defaults', () => {
    const onApply = jest.fn();
    render(
      <FiltersSheet
        visible
        filters={{ minAge: 30, maxAge: 40, maxDistanceKm: 5 }}
        distanceAvailable
        onApply={onApply}
        onClose={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByText('Réinitialiser'));
    fireEvent.press(screen.getByText('Appliquer'));
    expect(onApply).toHaveBeenCalledWith(DEFAULT_DISCOVER_FILTERS);
  });
});

describe('NoMoreProfiles — premium empty state', () => {
  it('offers a way back home when the screen provides one', () => {
    const onOpenHome = jest.fn();
    render(
      <NoMoreProfiles
        filtersActive={false}
        refreshing={false}
        onRefresh={jest.fn()}
        onEditFilters={jest.fn()}
        onOpenOutings={jest.fn()}
        onOpenHome={onOpenHome}
      />,
    );
    expect(screen.getByText('Tu as tout vu pour le moment')).toBeTruthy();
    expect(screen.getByText(/Reviens plus tard pour découvrir qui sort ce soir/)).toBeTruthy();
    fireEvent.press(screen.getByText('Retour à l’accueil'));
    expect(onOpenHome).toHaveBeenCalledTimes(1);
  });
});
