import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import {
  Badge,
  Card,
  GlowBorder,
  LoadingSkeleton,
  Pill,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from '../src/components/ui';
import { contrastRatio } from '../src/lib/contrast';
import { colors, glow, gradients, touch, typography } from '../src/theme';

const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

describe('buttons', () => {
  it('press once, as a labelled button of at least 52 px', () => {
    const onPress = jest.fn();
    render(<PrimaryButton label='Continuer' onPress={onPress} testID='cta' />);
    fireEvent.press(screen.getByRole('button', { name: 'Continuer' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(flat('cta').minHeight).toBeGreaterThanOrEqual(touch.button);
    expect(flat('cta').backgroundColor).toBe(colors.pinkAction);
  });

  it('cannot be pressed while busy or disabled, and say so', () => {
    const onPress = jest.fn();
    const { rerender } = render(
      <PrimaryButton label='Envoyer' onPress={onPress} busy testID='cta' />,
    );
    fireEvent.press(screen.getByTestId('cta'));
    expect(screen.getByText('Un instant…')).toBeTruthy();
    expect(screen.getByTestId('cta').props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });
    rerender(<PrimaryButton label='Envoyer' onPress={onPress} disabled testID='cta' />);
    fireEvent.press(screen.getByTestId('cta'));
    expect(onPress).not.toHaveBeenCalled();
    expect(flat('cta').backgroundColor).toBe(colors.surfaceSoft);
  });

  it('use dark text on gold, and keep secondary buttons tappable', () => {
    render(
      <>
        <PrimaryButton tone='gold' label='Premium' onPress={jest.fn()} testID='gold' />
        <SecondaryButton tone='danger' label='Supprimer' onPress={jest.fn()} testID='second' />
      </>,
    );
    expect(StyleSheet.flatten(screen.getByText('Premium').props.style).color).toBe(colors.onGold);
    expect(flat('second').minHeight).toBeGreaterThanOrEqual(touch.min);
    expect(flat('second').borderColor).toBe(colors.danger);
  });
});

describe('surfaces and labels', () => {
  it('Pill exposes its role and selection, and glows only when selected', () => {
    const { rerender } = render(
      <Pill role='tab' label='Principal' selected={false} onPress={jest.fn()} testID='pill' />,
    );
    expect(screen.getByRole('tab', { name: 'Principal' })).toBeTruthy();
    expect(flat('pill').shadowOpacity).toBeUndefined();
    expect(flat('pill').minHeight).toBeGreaterThanOrEqual(touch.min);
    rerender(<Pill role='tab' label='Principal' selected onPress={jest.fn()} testID='pill' />);
    expect(screen.getByTestId('pill').props.accessibilityState).toMatchObject({ selected: true });
    expect(flat('pill').shadowOpacity).toBe(glow.pinkActive.shadowOpacity);
  });

  it('Card is calm by default and lit when highlighted', () => {
    const { rerender } = render(
      <Card tone='gold' testID='card'>
        <Text>x</Text>
      </Card>,
    );
    expect(flat('card').borderColor).toBe(colors.goldSoft);
    expect(flat('card').shadowOpacity).toBeUndefined();
    rerender(
      <Card tone='gold' highlighted testID='card'>
        <Text>x</Text>
      </Card>,
    );
    expect(flat('card').borderColor).toBe(colors.gold);
    expect(flat('card').shadowOpacity).toBe(glow.gold.shadowOpacity);
  });

  it('GlowBorder frames its content with the tone and strength asked for', () => {
    render(
      <GlowBorder tone='gold' strength='active' testID='frame'>
        <Text>contenu</Text>
      </GlowBorder>,
    );
    expect(screen.getByText('contenu')).toBeTruthy();
    expect(flat('frame').borderColor).toBe(colors.gold);
    expect(flat('frame').shadowOpacity).toBe(glow.goldActive.shadowOpacity);
  });

  it('SectionTitle is a header with at most one action', () => {
    const onPress = jest.fn();
    render(
      <SectionTitle eyebrow='CE SOIR' title='La carte' action={{ label: 'Agrandir', onPress }} />,
    );
    expect(screen.getByRole('header', { name: 'La carte' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Agrandir' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('Badge and LoadingSkeleton render readable, still content', () => {
    render(
      <>
        <Badge label='Partenaire' tone='gold' testID='badge' />
        <LoadingSkeleton rows={4} label='Chargement des conversations' />
      </>,
    );
    expect(flat('badge').fontSize).toBeGreaterThanOrEqual(11);
    expect(screen.getByRole('progressbar', { name: 'Chargement des conversations' })).toBeTruthy();
    expect(screen.getAllByTestId('loading-skeleton-row')).toHaveLength(4);
  });
});

describe('contrast of the tokens (WCAG AA, 4.5:1)', () => {
  const surfaces = [colors.canvas, colors.surface, colors.surfaceStrong, colors.surfaceSoft];

  it('computes known ratios', () => {
    expect(contrastRatio('#FFFFFF', '#000000', '#000000')).toBeCloseTo(21, 0);
    expect(contrastRatio('#FFFFFF', colors.pink)).toBeLessThan(4.5);
  });

  it('reads on filled buttons and badges', () => {
    expect(contrastRatio(colors.onAccent, colors.pinkAction)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.onGold, colors.gold)).toBeGreaterThanOrEqual(4.5);
  });

  it('pink text reads on the page and on cards, not on the soft grey', () => {
    for (const surface of [colors.canvas, colors.surface, colors.surfaceStrong])
      expect(contrastRatio(colors.pinkLight, surface)).toBeGreaterThanOrEqual(4.5);
    // surfaceSoft is for disabled and placeholder fills: pink text must not go on it.
    expect(contrastRatio(colors.pinkLight, colors.surfaceSoft)).toBeLessThan(4.5);
  });

  it.each([
    ['text', colors.text],
    ['mutedStrong', colors.mutedStrong],
    ['muted', colors.muted],
    ['gold', colors.gold],
    ['danger', colors.danger],
    ['green', colors.green],
  ])('%s text reads on every dark surface', (_name, color) => {
    for (const surface of surfaces)
      expect(contrastRatio(color, surface)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('design system rules', () => {
  const root = join(__dirname, '..', 'src');
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });

  it('has no hard-coded colour in the shared components', () => {
    const files = [
      ...walk(join(root, 'components', 'ui')),
      join(root, 'components', 'StateViews.tsx'),
    ];
    for (const file of files) {
      const found = readFileSync(file, 'utf8').match(/'#[0-9a-fA-F]{3,8}'|'rgba?\(/g) ?? [];
      expect({ file, found }).toEqual({ file, found: [] });
    }
  });

  it('has no text under 11 px anywhere in the app', () => {
    for (const file of walk(root).filter((name) => /\.tsx?$/.test(name))) {
      const source = readFileSync(file, 'utf8');
      const small = [...source.matchAll(/fontSize: (\d+(?:\.\d+)?)/g)].filter(
        (m) => Number(m[1]) < 11,
      );
      // The web map's injected CSS uses `font-size`, handled with the map in a later lot.
      expect({ file, small: small.map((m) => m[0]) }).toEqual({ file, small: [] });
    }
    for (const token of Object.values(typography))
      expect(token.fontSize).toBeGreaterThanOrEqual(11);
  });
});

describe('messages and profile surfaces', () => {
  const read = (path: string) => readFileSync(join(__dirname, '..', 'src', path), 'utf8');
  const files = [
    'screens/ChatListScreen.tsx',
    'screens/ChatScreen.tsx',
    'screens/ProfileScreen.tsx',
    'screens/ProfileDetailScreen.tsx',
    'components/chat/Composer.tsx',
    'components/chat/MessageBubble.tsx',
    'components/chat/InvitationCard.tsx',
    'components/profile/EditProfileForm.tsx',
    'components/profile/DeleteAccountSheet.tsx',
    'components/SafetyMenu.tsx',
  ];

  it('never fill with the accent pink, which white text cannot be read on', () => {
    for (const file of files) {
      const found = read(file).match(/backgroundColor: colors\.pink(?=[,}\s])/g) ?? [];
      expect({ file, found }).toEqual({ file, found: [] });
    }
  });

  it('have no hard-coded colour', () => {
    for (const file of files) {
      const found = read(file).match(/'#[0-9a-fA-F]{3,8}'|'rgba?\(/g) ?? [];
      expect({ file, found }).toEqual({ file, found: [] });
    }
  });

  it('keep the composer above the iOS keyboard, below the reserved notch', () => {
    expect(read('screens/ChatScreen.tsx')).toMatch(
      /keyboardVerticalOffset=\{Platform\.OS === 'ios' \? insets\.top : 0\}/,
    );
  });

  it('read the delete confirmation on its red button', () => {
    expect(contrastRatio(colors.canvas, colors.danger)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('metallic and neon fills', () => {
  it('keep their words readable on every stop', () => {
    for (const stop of gradients.goldFoil)
      expect(contrastRatio(colors.onGold, stop)).toBeGreaterThanOrEqual(4.5);
    for (const stop of gradients.pinkNeon)
      expect(contrastRatio(colors.onAccent, stop)).toBeGreaterThanOrEqual(4.5);
  });
});
