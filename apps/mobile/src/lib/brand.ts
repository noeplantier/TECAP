import type { ImageSourcePropType } from 'react-native';

/**
 * Where the TÉCAP logo goes, and the single place to plug the official one in.
 *
 * Placement strategy (every spot renders `<BrandLogo size=… />`, never its own copy):
 * - `large`  : sign-in and launch screens
 * - `medium` : Home hero
 * - `small`  : screen headers (Sorties, Carte, Mon soir, Profil)
 *
 * When the official logo is delivered, add the file under `assets/brand/` and set
 * `logoSource: require('../../assets/brand/logo.png')` and its `logoAspectRatio` (width / height).
 * Until then the wordmark below is used. No unofficial logo is invented here.
 */
export const BRAND: {
  name: string;
  tagline: string;
  logoSource: ImageSourcePropType | null;
  logoAspectRatio: number;
} = {
  name: 'TÉCAP',
  tagline: 'T’es où ? On se capte ?',
  logoSource: null,
  logoAspectRatio: 3.2,
};

export const LOGO_HEIGHT = { small: 22, medium: 32, large: 52 } as const;
