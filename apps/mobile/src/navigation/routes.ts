export type NavigationProp = {
  navigate: (name: string, params?: unknown) => void;
  goBack?: () => void;
};

export const TAB_ROUTES = {
  home: 'HomeTab',
  outings: 'OutingsTab',
  messages: 'MessagesTab',
  profile: 'ProfileTab',
  shop: 'ShopTab',
} as const;

export function navigateToTab(
  navigation: NavigationProp,
  tab: string,
  screen?: string,
  params?: Record<string, unknown>,
) {
  navigation.navigate('MainTabs', {
    screen: tab,
    ...(screen ? { params: { screen, ...(params ? { params } : {}) } } : {}),
  });
}

/** The app's front page, with the TÉCAP banner. */
export function goToHome(navigation: NavigationProp) {
  navigateToTab(navigation, TAB_ROUTES.home, 'Home');
}

/**
 * A person's page, opened over whatever screen asked for it, so that back returns there. A match
 * is given its conversation, to write rather than like again.
 */
export function goToProfile(navigation: NavigationProp, profileId: string, matchId?: string) {
  navigation.navigate('ProfileDetail', { profileId, ...(matchId ? { matchId } : {}) });
}

/** A venue opened over the current screen (a profile, say), so that back returns to it. */
export function goToVenue(navigation: NavigationProp, venue: string) {
  navigation.navigate('Venue', { venue });
}

export function goToOutings(
  navigation: NavigationProp,
  screen = 'OutingsHome',
  params?: Record<string, unknown>,
) {
  navigateToTab(navigation, TAB_ROUTES.outings, screen, params);
}

export function goToMessages(
  navigation: NavigationProp,
  screen = 'MessagesHome',
  params?: Record<string, unknown>,
) {
  navigateToTab(navigation, TAB_ROUTES.messages, screen, params);
}

export function goToShop(
  navigation: NavigationProp,
  screen = 'ShopHome',
  params?: Record<string, unknown>,
) {
  navigateToTab(navigation, TAB_ROUTES.shop, screen, params);
}
