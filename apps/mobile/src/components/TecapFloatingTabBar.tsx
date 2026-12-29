import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tapFeedback } from '../lib/haptics';
import { isBackendEnabled } from '../lib/runtime';
import { useUnreadMessageCount, useUnreadRealtime } from '../hooks';
import { useAppStore } from '../state/useAppStore';
import { background, colors, gradients, radius } from '../theme';
import { NeonIcon, type NeonIconName } from './NeonIcon';
import { UpdateNotice } from './pwa/PwaPrompts';

type TabBarState = {
  index: number;
  routes: Array<{
    key: string;
    name: string;
    state?: { index?: number; routes: Array<{ name: string }> };
    params?: object;
  }>;
};
type TabBarNavigation = { navigate: (name: string, params?: object) => void };
type TabDefinition = {
  label: string;
  icon: NeonIconName;
  activeIcon: NeonIconName;
  accent?: 'pink' | 'gold';
};

const tabItems: Record<string, TabDefinition> = {
  HomeTab: { label: 'Home', icon: 'home-outline', activeIcon: 'home', accent: 'pink' },
  OutingsTab: {
    label: 'Sorties',
    icon: 'location-outline',
    activeIcon: 'location',
    accent: 'pink',
  },
  MessagesTab: {
    label: 'Messages',
    icon: 'chatbubble-ellipses-outline',
    activeIcon: 'chatbubble-ellipses',
    accent: 'pink',
  },
  ProfileTab: { label: 'Profil', icon: 'person-outline', activeIcon: 'person', accent: 'pink' },
  ShopTab: {
    label: 'Boutique',
    icon: 'bag-handle-outline',
    activeIcon: 'bag-handle',
    accent: 'gold',
  },
};
const tabRoots: Record<string, string> = {
  HomeTab: 'Home',
  OutingsTab: 'OutingsHome',
  MessagesTab: 'MessagesHome',
  ProfileTab: 'ProfileHome',
  ShopTab: 'ShopHome',
};

export function TecapFloatingTabBar({
  state,
  navigation,
}: {
  state: TabBarState;
  navigation: TabBarNavigation;
}) {
  const insets = useSafeAreaInsets();
  const localUnread = useAppStore(
    (appState) =>
      appState.messages.filter((message) => !message.read && message.sender === 'them').length,
  );
  const remoteUnread = useUnreadMessageCount();
  useUnreadRealtime();

  const unreadCount = isBackendEnabled ? (remoteUnread.data ?? 0) : localUnread;
  // Inside a conversation the composer needs the whole bottom of the screen.
  const focusedRoute = state.routes[state.index];
  const nested = focusedRoute?.state;
  // Until the nested stack has a state of its own, the screen asked for is in the params.
  const nestedName = nested
    ? nested.routes[nested.index ?? nested.routes.length - 1]?.name
    : (focusedRoute?.params as { screen?: string } | undefined)?.screen;
  if (focusedRoute?.name === 'MessagesTab' && nestedName === 'Conversation') return null;
  return (
    <>
      <UpdateNotice />
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {/* Edge to edge and solid at both ends: the line never breaks or fades out. */}
        <LinearGradient
          pointerEvents='none'
          colors={gradients.barLine}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.line}
          testID='tab-bar-line'
        />
        <View style={styles.tabs} accessibilityRole='tablist'>
          {state.routes.map((route) => {
            const active = state.routes[state.index]?.name === route.name;
            const item = tabItems[route.name] ?? tabItems.HomeTab!;
            const gold = item.accent === 'gold';
            const color = active ? (gold ? colors.gold : colors.pink) : colors.mutedStrong;
            return (
              <Pressable
                key={route.key}
                onPress={() => {
                  if (!active) tapFeedback();
                  navigation.navigate(
                    route.name,
                    active ? { screen: tabRoots[route.name] } : undefined,
                  );
                }}
                accessibilityRole='tab'
                accessibilityState={{ selected: active }}
                accessibilityLabel={
                  route.name === 'MessagesTab' && unreadCount > 0
                    ? `${item.label}, ${unreadCount} message${unreadCount > 1 ? 's' : ''} non lu${unreadCount > 1 ? 's' : ''}`
                    : item.label
                }
                style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
              >
                <View
                  style={[
                    styles.indicator,
                    active && (gold ? styles.indicatorGold : styles.indicatorPink),
                  ]}
                >
                  <NeonIcon
                    name={active ? item.activeIcon : item.icon}
                    size={22}
                    color={color}
                    tone={active ? (gold ? 'gold' : 'pink') : 'none'}
                  />
                  {route.name === 'MessagesTab' && unreadCount > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[styles.label, { color }, active && styles.labelActive]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: background.elevated },
  line: { alignSelf: 'stretch', height: 2 },
  tabs: { flexDirection: 'row', paddingHorizontal: 4, paddingTop: 6 },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  pressed: { opacity: 0.72 },
  indicator: {
    width: 52,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicatorPink: { backgroundColor: colors.pinkSoft },
  indicatorGold: { backgroundColor: colors.goldSoft },
  badge: {
    position: 'absolute',
    top: -3,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: background.elevated,
    backgroundColor: colors.pinkAction,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  badgeText: { color: colors.text, fontSize: 11, lineHeight: 14, fontWeight: '700' },
  label: { fontSize: 11, lineHeight: 14, includeFontPadding: false },
  labelActive: { fontWeight: '700' },
});
