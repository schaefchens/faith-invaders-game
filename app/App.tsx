/**
 * Faith Invaders — the standalone store app: the game, full screen.
 *
 * - Language follows the device (German → Deutsch, everything else → English).
 * - Progress is saved on the device (AsyncStorage). Only the online highscore list and the
 *   opt-in Player ID & backup talk to the server.
 * - The splash screen stays until the game reports it is ready.
 * - Leaving the app (home / back gesture) pauses the game; it resumes on the pause menu.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { getLocales } from 'expo-localization';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { FaithInvaders, createExpoHaptics } from 'faith-invaders';
import React, { useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

const STORAGE_KEY = 'faith-invaders:save:v1';
const BACKGROUND = '#05060f';

function deviceLocale(): 'en' | 'de' {
  try {
    return getLocales()[0]?.languageCode === 'de' ? 'de' : 'en';
  } catch {
    return 'en';
  }
}

function Game() {
  const insets = useSafeAreaInsets();
  const haptics = useMemo(() => createExpoHaptics(Haptics), []);
  const locale = useMemo(deviceLocale, []);
  const hideSplash = useCallback(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // never leave the splash up for long, even if the game should not report back
  useEffect(() => {
    const t = setTimeout(hideSplash, 4000);
    return () => clearTimeout(t);
  }, [hideSplash]);

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <FaithInvaders
        style={StyleSheet.absoluteFill}
        locale={locale}
        storage={AsyncStorage}
        storageKey={STORAGE_KEY}
        onHaptic={haptics}
        safeAreaInsets={insets}
        backgroundColor={BACKGROUND}
        onReady={hideSplash}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider style={styles.root}>
      <Game />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
});
