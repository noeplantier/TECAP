export const background = {
  base: '#050505',
  night: '#090909',
  elevated: '#111111',
  card: '#171717',
  glass: 'rgba(27,27,29,0.90)',
  overlay: 'rgba(0,0,0,0.82)',
} as const;

export const text = {
  primary: '#FFFFFF',
  secondary: 'rgba(255,255,255,0.82)',
  muted: 'rgba(255,255,255,0.58)',
} as const;

/** TÉCAP uses pink for action and gold only for Premium and the shop. */
export const brand = {
  pink: '#F81795',
  hotPink: '#F81795',
  pinkElectric: '#F81795',
  pinkLight: '#F81795',
  magenta: '#F81795',
  magentaDeep: '#F81795',
  gold: '#FED176',
  goldHot: '#FED176',
  goldLight: '#FED176',
  goldWhite: '#FED176',
  goldDeep: '#FED176',
  violetDeep: '#5B3A78',
  /** Pink for filled buttons: white text on it reads at 4.9:1 (3.8:1 on the accent pink). */
  pinkDeep: '#D6127F',
} as const;

export const status = {
  success: '#70D7A4',
  danger: '#FF547F',
} as const;

/** Legacy aliases keep existing screens source-compatible using only brand tokens and neutral tints. */
export const colors = {
  canvas: background.base,
  surface: background.elevated,
  surfaceStrong: background.card,
  surfaceSoft: '#202020',
  text: text.primary,
  muted: text.muted,
  mutedStrong: text.secondary,
  pink: brand.pink,
  pinkSoft: 'rgba(248,23,149,0.22)',
  pinkElectric: brand.pink,
  pinkLight: brand.pink,
  magenta: brand.pink,
  magentaDeep: brand.pink,
  hotPink: brand.pink,
  gold: brand.gold,
  goldHot: brand.gold,
  goldLight: brand.gold,
  goldWhite: brand.gold,
  goldDeep: brand.gold,
  goldSoft: 'rgba(254,209,118,0.24)',
  violetDeep: brand.violetDeep,
  ivory: '#FFFFFF',
  ivoryText: '#050505',
  green: status.success,
  danger: status.danger,
  line: 'rgba(255,255,255,0.16)',
  lineBright: 'rgba(255,255,255,0.20)',
  overlay: background.overlay,
  pinkWash: 'rgba(248,23,149,0.08)',
  pinkGlow: 'rgba(248,23,149,0.16)',
  goldWash: 'rgba(254,209,118,0.07)',
  goldGlow: 'rgba(254,209,118,0.14)',
  /** Fill of primary pink buttons, with `onAccent` text. */
  pinkAction: brand.pinkDeep,
  onAccent: '#FFFFFF',
  onGold: '#050505',
  /** Darkens photos behind text, as the shop hero does. */
  scrim: 'rgba(5,5,5,0.48)',
  scrimStrong: 'rgba(5,5,5,0.66)',
  /** Dark glass for floating surfaces; opaque enough to read when blur is unsupported. */
  glass: background.glass,
  violetWash: 'rgba(91,58,120,0.28)',
  /** Highlights and edges of the metallic gold used on holographic cards. */
  goldShine: '#FFF3D0',
  goldEdge: '#C79A4B',
  /** Dark, warm ink the gold sits on. */
  holoInk: '#0C0905',
  /** The thin light on top of a filled control. */
  gleam: 'rgba(255,255,255,0.34)',
} as const;

export const spacing = { xs: 6, sm: 10, md: 14, lg: 20, xl: 28, xxl: 36 };
/** `lg` for cards, `md` for inner tiles, `icon` for square icon tiles, `pill` for buttons. */
export const radius = { sm: 10, icon: 13, md: 14, lg: 20, pill: 999 };
/** Smallest touch target. */
export const touch = { min: 44, button: 52 } as const;
export const motion = { quick: 160, base: 220 } as const;
/** One type scale, taken from the shop. Nothing in the app goes under 11 px. */
export const typography = {
  display: { fontSize: 29, lineHeight: 33, fontWeight: '700' as const },
  screenTitle: { fontSize: 27, lineHeight: 32, fontWeight: '700' as const },
  title: { fontSize: 20, lineHeight: 25, fontWeight: '700' as const },
  cardTitle: { fontSize: 16, lineHeight: 21, fontWeight: '700' as const },
  button: { fontSize: 16, lineHeight: 21, fontWeight: '700' as const },
  body: { fontSize: 14, lineHeight: 20 },
  bodySmall: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16 },
  eyebrow: { fontSize: 12, lineHeight: 16, letterSpacing: 1.1, fontWeight: '700' as const },
};

export const glow = {
  pink: {
    shadowColor: brand.pink,
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  gold: {
    shadowColor: brand.gold,
    shadowOpacity: 0.12,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  /** The stronger halo of a selected shop tab. Reserved for what is selected or primary. */
  pinkActive: {
    shadowColor: brand.pink,
    shadowOpacity: 0.65,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 9,
  },
  /** The wide gold halo of a partner's holographic card. */
  goldHalo: {
    shadowColor: brand.gold,
    shadowOpacity: 0.42,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  goldActive: {
    shadowColor: brand.gold,
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 9,
  },
} as const;

export const gradients = {
  // Deep pink: white words sit on it.
  primaryCta: ['rgba(214,18,127,0.94)', brand.pinkDeep, brand.pinkDeep],
  premiumCta: ['rgba(254,209,118,0.94)', brand.gold, brand.gold],
  matchHalo: ['rgba(248,23,149,0.30)', 'rgba(248,23,149,0.10)', background.base],
  cardOverlay: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.88)'],
  /** Over the Home hero photo, ending on the page colour. */
  heroShade: ['rgba(5,5,5,0.10)', 'rgba(5,5,5,0.28)', background.base],
  /** Under the words of a picture tile. */
  tileShade: ['rgba(0,0,0,0.10)', 'rgba(0,0,0,0.78)'],
  /** Bottom of a full-bleed photo, so the words on it stay readable. */
  photoFade: ['rgba(5,5,5,0)', 'rgba(5,5,5,0.55)', 'rgba(5,5,5,0.94)'],
  /** Restrained violet accent behind a header or a celebration. */
  violetAccent: ['rgba(91,58,120,0.42)', 'rgba(91,58,120,0)'],
  /** Polished gold, left to right. Dark words read on every stop. */
  goldFoil: ['#C79A4B', brand.gold, '#FFF3D0', brand.gold, '#C79A4B'],
  /** Neon pink for filled buttons. White words read on every stop. */
  pinkNeon: ['#B80F6E', brand.pinkDeep, '#C4107A'],
  /** The futuristic underline of headings; it fades out to the right. */
  hudLine: [brand.pink, brand.gold, 'rgba(254,209,118,0)'],
  /** The top line of the tab bar: solid from one edge to the other. */
  barLine: [brand.pink, brand.gold],
  /** The iridescent band that moves across a holographic card. */
  holoSheen: [
    'rgba(255,255,255,0)',
    'rgba(248,23,149,0.20)',
    'rgba(255,243,208,0.40)',
    'rgba(126,214,255,0.16)',
    'rgba(255,255,255,0)',
  ],
  holoBase: ['#2C1F09', '#0C0905', '#210B18'],
} as const;
