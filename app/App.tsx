/**
 * Faith Invaders — the standalone store app: the game, full screen.
 *
 * - Language follows the device (German → Deutsch, everything else → English).
 * - Progress is saved on the device (AsyncStorage). Only the online highscore list and the
 *   opt-in Player ID & backup talk to the server.
 * - The splash screen stays until the game reports it is ready.
 * - Leaving the app (home / back gesture) pauses the game; it resumes on the pause menu.
 * - The title screen shows the app's version (app.json). An Android app installed from the
 *   website's APK (not from Google Play) asks the website for a newer APK at start and offers it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { getLocales } from 'expo-localization';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { FaithInvaders, createExpoHaptics } from 'faith-invaders';
import React, { useCallback, useEffect, useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import appJson from './app.json';
import { installerPackage } from './modules/install-source';

SplashScreen.preventAutoHideAsync().catch(() => {});

const STORAGE_KEY = 'faith-invaders:save:v1';
const BACKGROUND = '#05060f';
/** The game's website (publisher.config.mjs `website`): app-version.json and the APK live there. */
const WEBSITE = 'https://faithinvaders.games.schaefchens.de';
const GOOGLE_PLAY = 'com.android.vending';

/** The version for the title screen, and where an install from the website's APK looks for updates. */
function appInfo(): { version: string; build: number; updateUrl?: string } {
  const e = appJson.expo;
  const build = Platform.OS === 'android' ? e.android.versionCode : Number(e.ios.buildNumber) || 0;
  // Google Play updates the app itself (and Android would refuse an APK signed with the upload key);
  // unknown (no native module) offers nothing
  const installer = Platform.OS === 'android' ? installerPackage() : undefined;
  const fromApk = installer !== undefined && installer !== GOOGLE_PLAY;
  return { version: e.version, build, updateUrl: fromApk ? `${WEBSITE}/app-version.json` : undefined };
}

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
  const app = useMemo(appInfo, []);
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
        app={app}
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
