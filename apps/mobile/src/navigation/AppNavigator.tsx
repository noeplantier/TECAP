import {
  createNavigationContainerRef,
  NavigationContainer,
  DarkTheme,
  type NavigatorScreenParams,
} from '@react-navigation/native';
import type { LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import * as Notifications from 'expo-notifications';
import { useEffect, type ReactNode } from 'react';
import { UpdateNotice } from '../components/pwa/PwaPrompts';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { AuthScreen } from '../screens/AuthScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { MatchScreen } from '../screens/MatchScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { ChatListScreen } from '../screens/ChatListScreen';
import { EveningStatusScreen } from '../screens/EveningStatusScreen';
import { MapScreen } from '../screens/MapScreen';
import { NightScreen } from '../screens/NightScreen';
import { PassScreen } from '../screens/PassScreen';
import { EventsScreen } from '../screens/EventsScreen';
import { ShopScreen } from '../screens/ShopScreen';
import { InvitationFlowScreen } from '../screens/InvitationFlowScreen';
import { IncomingRequestScreen } from '../screens/IncomingRequestScreen';
import { ProfileDetailScreen } from '../screens/ProfileDetailScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { SafetyScreen } from '../screens/SafetyScreen';
import { LikesScreen } from '../screens/LikesScreen';
import { ProEventsScreen } from '../screens/pro/ProEventsScreen';
import { ProHomeScreen } from '../screens/pro/ProHomeScreen';
import { ProOffersScreen } from '../screens/pro/ProOffersScreen';
import { ProVenueScreen } from '../screens/pro/ProVenueScreen';
import { AgendaScreen } from '../screens/AgendaScreen';
import { VenueDetailScreen, ZoneWaitlistScreen } from '../screens/CommunityScreens';
import { AdminDashboardScreen } from '../screens/AdminDashboardScreen';
import { AdminPrivacyScreen } from '../screens/AdminPrivacyScreen';
import { AdminQrScreen } from '../screens/AdminQrScreen';
import { AdminVenuesScreen } from '../screens/AdminVenuesScreen';
import { ConfirmEmailScreen } from '../screens/ConfirmEmailScreen';
import { PreregisterScreen } from '../screens/PreregisterScreen';
import { ErrorState, LoadingState } from '../components/StateViews';
import { useOwnProfile } from '../hooks';
import { isBackendEnabled, isMisconfigured } from '../lib/runtime';
import { ConfigErrorScreen } from '../screens/ConfigErrorScreen';
import { ProfileSetupScreen } from '../screens/ProfileSetupScreen';
import { signOut } from '../services';
import { useSession } from '../state/SessionProvider';
import { colors } from '../theme';
import { TecapFloatingTabBar } from '../components/TecapFloatingTabBar';
import { TECAP_TAB_ORDER } from './tabConfig';

const RootStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const OutingsStack = createNativeStackNavigator();
const MessagesStack = createNativeStackNavigator();
const ProfileStack = createNativeStackNavigator();
const ShopStack = createNativeStackNavigator();

type PersonParams = {
  matchId?: string;
  profileId?: string;
  profileName?: string;
  profilePhoto?: string;
  venue?: string;
  status?: string;
};
type OutingsParamList = {
  OutingsHome: undefined;
  Map: undefined;
  EveningStatus: { venue?: string } | undefined;
  Night: undefined;
  Pass: undefined;
  VenueDetail: { venue?: string; venueId?: string; count?: number; kind?: string } | undefined;
  Agenda: undefined;
  WhoLikedMe: undefined;
};
type MessagesParamList = {
  MessagesHome: undefined;
  Conversation: { matchId?: string } | undefined;
  Invitation:
    | {
        matchId?: string;
        profileId?: string;
        profileName?: string;
        profilePhoto?: string;
        venue?: string;
      }
    | undefined;
  IncomingRequest: { requestId?: string } | undefined;
};
type ProfileParamList = {
  ProfileHome: undefined;
  Notifications: undefined;
  Safety: undefined;
};
type ShopParamList = { ShopHome: undefined };
type MainTabParamList = {
  HomeTab: NavigatorScreenParams<{ Home: undefined }>;
  OutingsTab: NavigatorScreenParams<OutingsParamList>;
  MessagesTab: NavigatorScreenParams<MessagesParamList>;
  ProfileTab: NavigatorScreenParams<ProfileParamList>;
  ShopTab: NavigatorScreenParams<ShopParamList>;
};
type RootParamList = {
  Auth: undefined;
  ProfileDetail: { profileId?: string; matchId?: string } | undefined;
  Match: PersonParams | undefined;
  Invitation: PersonParams | undefined;
  Venue: { venue: string };
  ZoneWaitlist: undefined;
  JoinScan: { code: string };
  Preregister: undefined;
  ConfirmEmail: { token: string };
  ProHome: undefined;
  ProVenue: undefined;
  ProEvents: undefined;
  ProOffers: undefined;
  AdminDashboard: undefined;
  AdminVenues: undefined;
  AdminPrivacy: undefined;
  AdminQr: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList>;
};
const navigationRef = createNavigationContainerRef<RootParamList>();
const linking: LinkingOptions<RootParamList> = {
  prefixes: [],
  config: {
    screens: {
      Auth: 'auth',
      ProfileDetail: 'membre/:profileId',
      Match: 'match',
      Invitation: 'invitation',
      Venue: 'lieu',
      ZoneWaitlist: 'waitlist',
      JoinScan: 'j/:code',
      Preregister: 'preinscription',
      ConfirmEmail: 'confirm/:token',
      ProHome: 'pro',
      ProVenue: 'pro/venue',
      ProEvents: 'pro/events',
      ProOffers: 'pro/offers',
      AdminDashboard: 'pro/admin',
      AdminVenues: 'pro/admin/venues',
      AdminPrivacy: 'pro/admin/privacy',
      AdminQr: 'pro/qr',
      MainTabs: {
        path: '',
        screens: {
          HomeTab: { path: 'home', screens: { Home: '' } },
          OutingsTab: {
            path: 'outings',
            screens: {
              OutingsHome: '',
              Map: 'map',
              Agenda: 'agenda',
              VenueDetail: 'venue',
              EveningStatus: 'evening-status',
              Night: 'night',
              Pass: 'pass',
            },
          },
          MessagesTab: {
            path: 'messages',
            screens: {
              MessagesHome: '',
              Conversation: 'conversation/:matchId',
              Invitation: 'messages-invitation',
              IncomingRequest: 'request',
            },
          },
          ProfileTab: {
            path: 'profile',
            screens: { ProfileHome: '', Notifications: 'notifications', Safety: 'safety' },
          },
          ShopTab: { path: 'shop', screens: { ShopHome: '' } },
        },
      },
    },
  },
};

function navigateFromNotification(data: Record<string, unknown>) {
  if (!navigationRef.isReady()) return;
  const matchId = typeof data.matchId === 'string' ? data.matchId : undefined;
  if (matchId) {
    navigationRef.navigate('MainTabs', {
      screen: 'MessagesTab',
      params: { screen: 'Conversation', params: { matchId } },
    });
    return;
  }
  if (data.route === 'EveningStatus') {
    navigationRef.navigate('MainTabs', {
      screen: 'OutingsTab',
      params: { screen: 'EveningStatus' },
    });
  } else if (data.route === 'Shop') {
    navigationRef.navigate('MainTabs', { screen: 'ShopTab', params: { screen: 'ShopHome' } });
  } else if (data.route === 'Map') {
    navigationRef.navigate('MainTabs', { screen: 'OutingsTab', params: { screen: 'Map' } });
  }
}

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.canvas,
    card: colors.canvas,
    primary: colors.pink,
    text: colors.text,
    border: colors.line,
  },
};

function HomeStackScreen() {
  return (
    <HomeStack.Navigator screenOptions={{ headerShown: false }}>
      <HomeStack.Screen name='Home' component={HomeScreen} />
    </HomeStack.Navigator>
  );
}

function OutingsStackScreen() {
  return (
    <OutingsStack.Navigator screenOptions={{ headerShown: false }}>
      <OutingsStack.Screen name='OutingsHome' component={EventsScreen} />
      <OutingsStack.Screen name='Map' component={MapScreen} />
      <OutingsStack.Screen name='EveningStatus' component={EveningStatusScreen} />
      <OutingsStack.Screen name='Night' component={NightScreen} />
      <OutingsStack.Screen name='Pass' component={PassScreen} />
      <OutingsStack.Screen name='VenueDetail' component={VenueDetailScreen} />
      <OutingsStack.Screen name='Agenda' component={AgendaScreen} />
      <OutingsStack.Screen name='WhoLikedMe' component={LikesScreen} />
    </OutingsStack.Navigator>
  );
}

function MessagesStackScreen() {
  return (
    <MessagesStack.Navigator screenOptions={{ headerShown: false }}>
      <MessagesStack.Screen name='MessagesHome' component={ChatListScreen} />
      <MessagesStack.Screen name='Conversation' component={ChatScreen} />
      <MessagesStack.Screen name='Invitation' component={InvitationFlowScreen} />
      <MessagesStack.Screen name='IncomingRequest' component={IncomingRequestScreen} />
    </MessagesStack.Navigator>
  );
}

function ProfileStackScreen() {
  return (
    <ProfileStack.Navigator screenOptions={{ headerShown: false }}>
      <ProfileStack.Screen name='ProfileHome' component={ProfileScreen} />
      <ProfileStack.Screen name='Notifications' component={NotificationsScreen} />
      <ProfileStack.Screen name='Safety' component={SafetyScreen} />
    </ProfileStack.Navigator>
  );
}

function ShopStackScreen() {
  return (
    <ShopStack.Navigator screenOptions={{ headerShown: false }}>
      <ShopStack.Screen name='ShopHome' component={ShopScreen} />
    </ShopStack.Navigator>
  );
}

const tabScreens = {
  HomeTab: HomeStackScreen,
  OutingsTab: OutingsStackScreen,
  MessagesTab: MessagesStackScreen,
  ProfileTab: ProfileStackScreen,
  ShopTab: ShopStackScreen,
};

function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName='HomeTab'
      tabBar={(props) => <TecapFloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, tabBarHideOnKeyboard: true }}
    >
      {TECAP_TAB_ORDER.map(({ name }) => (
        <Tab.Screen key={name} name={name} component={tabScreens[name]} />
      ))}
    </Tab.Navigator>
  );
}

function Splash() {
  return (
    <View style={styles.center}>
      <Text style={styles.wordmark}>TÉCAP</Text>
    </View>
  );
}

/** The tab bar carries the update notice; a screen without it carries its own, underneath. */
function WithUpdateNotice({ children }: { children: ReactNode }) {
  return (
    <View style={styles.fill}>
      <View style={styles.fill}>{children}</View>
      <UpdateNotice atScreenEdge />
    </View>
  );
}

/** Backend mode only: a signed-in account must have a profile before it reaches the tabs. */
function ProfileGate() {
  const profile = useOwnProfile();
  const leave = () => {
    void signOut().catch(() => undefined);
  };
  if (profile.isLoading) return <LoadingState label='Chargement de ton profil…' />;
  if (profile.isError)
    return (
      <View style={styles.center}>
        <ErrorState
          error={profile.error}
          title='Profil indisponible'
          onRetry={() => void profile.refetch()}
        />
      </View>
    );
  if (!profile.data)
    return (
      <WithUpdateNotice>
        <ProfileSetupScreen onSignOut={leave} />
      </WithUpdateNotice>
    );
  return <MainTabs />;
}

export function AppNavigator() {
  const session = useSession();
  const isSignedIn = session.status === 'signedIn';
  useEffect(() => {
    if (!isSignedIn || Platform.OS === 'web') return;
    const responseSubscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data;
        navigateFromNotification(
          typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {},
        );
      },
    );
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response) return;
      const data = response.notification.request.content.data;
      navigateFromNotification(
        typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {},
      );
    });
    return () => responseSubscription.remove();
  }, [isSignedIn]);
  if (isMisconfigured) return <ConfigErrorScreen />;
  if (session.status === 'loading') return <Splash />;
  return (
    <NavigationContainer
      ref={navigationRef}
      linking={Platform.OS === 'web' ? linking : undefined}
      theme={navigationTheme}
    >
      <RootStack.Navigator
        screenOptions={{ headerShown: false }}
        screenLayout={({ route, children }) =>
          route.name === 'MainTabs' ? children : <WithUpdateNotice>{children}</WithUpdateNotice>
        }
      >
        {!isSignedIn ? (
          <RootStack.Screen name='Auth' component={AuthScreen} />
        ) : (
          <RootStack.Screen name='MainTabs' component={isBackendEnabled ? ProfileGate : MainTabs} />
        )}
        {isSignedIn ? (
          <>
            {/* Over the tabs: back returns to the screen the person was opened from. */}
            <RootStack.Screen name='ProfileDetail' component={ProfileDetailScreen} />
            <RootStack.Screen name='Venue' component={VenueDetailScreen} />
            <RootStack.Screen name='Match' component={MatchScreen} />
            <RootStack.Screen name='Invitation' component={InvitationFlowScreen} />
          </>
        ) : null}
        <RootStack.Screen name='ZoneWaitlist' component={ZoneWaitlistScreen} />
        <RootStack.Screen name='JoinScan' component={PreregisterScreen} />
        <RootStack.Screen name='Preregister' component={PreregisterScreen} />
        <RootStack.Screen name='ConfirmEmail' component={ConfirmEmailScreen} />
        {isSignedIn && isBackendEnabled ? (
          <>
            <RootStack.Screen name='ProHome' component={ProHomeScreen} />
            <RootStack.Screen name='ProVenue' component={ProVenueScreen} />
            <RootStack.Screen name='ProEvents' component={ProEventsScreen} />
            <RootStack.Screen name='ProOffers' component={ProOffersScreen} />
            <RootStack.Screen name='AdminDashboard' component={AdminDashboardScreen} />
            <RootStack.Screen name='AdminVenues' component={AdminVenuesScreen} />
            <RootStack.Screen name='AdminPrivacy' component={AdminPrivacyScreen} />
            <RootStack.Screen name='AdminQr' component={AdminQrScreen} />
          </>
        ) : null}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  wordmark: { color: colors.gold, fontSize: 24, fontWeight: '700', letterSpacing: 3 },
});
