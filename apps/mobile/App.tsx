import 'react-native-gesture-handler';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UpdateNotice } from './src/components/pwa/PwaPrompts';
import { TopInset } from './src/components/TopInset';
import { startPwa } from './src/lib/pwa';
import { queryClient } from './src/lib/query-client';
import { AppNavigator } from './src/navigation/AppNavigator';
import { SessionProvider } from './src/state/SessionProvider';
import { colors } from './src/theme';

export default function App() {
  const [iconsLoaded, iconError] = useFonts({
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro must emit a publishable font asset.
    Ionicons: require('./assets/Ionicons.ttf'),
  });

  // Web only (a no-op elsewhere): install prompt, update notice and, in production over https,
  // the service worker.
  useEffect(() => startPwa(), []);

  if (!iconsLoaded && !iconError) {
    return (
      <View style={styles.fontLoading}>
        <Text style={styles.loadingWordmark}>TÉCAP</Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <View style={Platform.OS === 'web' ? styles.webShell : styles.nativeShell}>
        <View style={Platform.OS === 'web' ? styles.webApp : styles.nativeApp}>
          <QueryClientProvider client={queryClient}>
            <SafeAreaProvider>
              <SessionProvider>
                <StatusBar style='light' />
                <TopInset />
                <AppNavigator />
                <UpdateNotice />
              </SessionProvider>
            </SafeAreaProvider>
          </QueryClientProvider>
        </View>
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  gestureRoot: { flex: 1 },
  fontLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  loadingWordmark: {
    color: colors.gold,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 3,
    textShadowColor: colors.pinkElectric,
    textShadowRadius: 18,
  },
  nativeShell: { flex: 1, backgroundColor: colors.canvas },
  nativeApp: { flex: 1 },
  webShell: {
    flex: 1,
    minHeight: '100%',
    alignItems: 'center',
    backgroundColor: colors.canvas,
  },
  webApp: {
    width: '100%',
    maxWidth: 480,
    minHeight: '100%',
    backgroundColor: colors.canvas,
  },
});
