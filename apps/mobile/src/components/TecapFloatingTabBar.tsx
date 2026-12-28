import { useEffect, useState } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isBackendEnabled } from '../lib/runtime';
import { useUnreadMessageCount, useUnreadRealtime } from '../hooks';
import { useAppStore } from '../state/useAppStore';
import { background, colors, glow, gradients, radius } from '../theme';
import { NeonIcon, type NeonIconName } from './NeonIcon';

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
  DiscoverTab: { label: 'Découvrir', icon: 'eye-outline', activeIcon: 'eye', accent: 'pink' },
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
  DiscoverTab: 'DiscoverHome',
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
  // On narrow phones the dock hugs the edges so no label is cut.
  const narrow = useWindowDimensions().width < 360;
  const [discoverBlinkSignal, setDiscoverBlinkSignal] = useState(0);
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
    <View
      style={[
        styles.dock,
        narrow && styles.dockNarrow,
        { paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      <View style={styles.capsule} accessibilityRole='tablist'>
        <LinearGradient
          pointerEvents='none'
          colors={gradients.hudLine}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.capsuleLine}
        />
        {state.routes.map((route) => {
          const active = state.routes[state.index]?.name === route.name;
          const item = tabItems[route.name] ?? tabItems.DiscoverTab!;
          const color = active
            ? item.accent === 'gold'
              ? colors.gold
              : colors.pink
            : colors.mutedStrong;
          return (
            <Pressable
              key={route.key}
              onPress={() => {
                if (route.name === 'DiscoverTab') {
                  setDiscoverBlinkSignal((signal) => signal + 1);
                }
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
              hitSlop={4}
              style={({ pressed }) => [
                styles.tab,
                active && (item.accent === 'gold' ? styles.tabActiveGold : styles.tabActivePink),
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.iconWrap}>
                {route.name === 'DiscoverTab' ? (
                  <DiscoverEyeIcon
                    color={color}
                    active={active}
                    blinkSignal={discoverBlinkSignal}
                  />
                ) : (
                  <NeonIcon
                    name={active ? item.activeIcon : item.icon}
                    size={20}
                    color={color}
                    tone={active ? (item.accent === 'gold' ? 'gold' : 'pink') : 'none'}
                  />
                )}
                {route.name === 'MessagesTab' && unreadCount > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                  </View>
                )}
              </View>
              <Text
                style={[styles.label, { color }, active && styles.labelActive]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DiscoverEyeIcon({
  color,
  active,
  blinkSignal,
}: {
  color: string;
  active: boolean;
  blinkSignal: number;
}) {
  const reduceMotion = useReducedMotion();
  const scaleY = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: scaleY.value }],
  }));

  useEffect(() => {
    if (blinkSignal === 0 || reduceMotion) return;
    scaleY.value = withSequence(
      withTiming(0.06, { duration: 75, easing: Easing.in(Easing.quad) }),
      withTiming(1, { duration: 125, easing: Easing.out(Easing.quad) }),
    );
  }, [blinkSignal, reduceMotion, scaleY]);

  return (
    <Animated.View style={animatedStyle}>
      <NeonIcon
        name={active ? 'eye' : 'eye-outline'}
        size={20}
        color={color}
        tone={active ? 'pink' : 'none'}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: { paddingHorizontal: 6, paddingTop: 6, backgroundColor: 'transparent' },
  dockNarrow: { paddingHorizontal: 2 },
  capsule: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: background.glass,
    borderColor: colors.lineBright,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: background.base,
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  capsuleLine: { position: 'absolute', top: 0, left: 28, right: 28, height: 1 },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRadius: radius.pill,
  },
  tabActivePink: {
    backgroundColor: colors.pinkWash,
    borderColor: colors.pink,
    borderWidth: StyleSheet.hairlineWidth,
    ...glow.pink,
  },
  tabActiveGold: {
    backgroundColor: colors.goldWash,
    borderColor: colors.gold,
    borderWidth: StyleSheet.hairlineWidth,
    ...glow.gold,
  },
  pressed: { opacity: 0.72 },
  iconWrap: { minHeight: 22, minWidth: 24, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -9,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.pinkAction,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: colors.text, fontSize: 11, fontWeight: '800' },
  label: { fontSize: 11, letterSpacing: -0.3, includeFontPadding: false },
  labelActive: { fontWeight: '700' },
});
