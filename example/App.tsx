import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { FaithInvaders, createExpoHaptics } from 'faith-invaders';
import type { GameOverInfo, SaveData } from 'faith-invaders';
import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const STORAGE_KEY = 'faith-invaders:save:v1';

function GameScreen({ onClose, onSave, onGameOver }: {
  onClose: () => void;
  onSave: (save: SaveData) => void;
  onGameOver: (info: GameOverInfo) => void;
}) {
  const insets = useSafeAreaInsets();
  const haptics = useMemo(() => createExpoHaptics(Haptics), []);

  // Android hardware back → leave the game (progress is saved continuously).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <StatusBar hidden />
      <FaithInvaders
        style={StyleSheet.absoluteFill}
        locale="en"
        storage={AsyncStorage}
        storageKey={STORAGE_KEY}
        onHaptic={haptics}
        safeAreaInsets={insets}
        onExit={onClose}
        onSave={onSave}
        onGameOver={onGameOver}
        loadingView={<Text style={styles.loading}>Loading…</Text>}
      />
    </View>
  );
}

function HomeScreen({ onPlay, best, talents, lastScore }: {
  onPlay: () => void;
  best: number;
  talents: number;
  lastScore: number | null;
}) {
  return (
    <SafeAreaView style={styles.home}>
      <StatusBar style="light" />
      <Text style={styles.kicker}>Example host app</Text>
      <Text style={styles.title}>Faith Invaders</Text>
      <Text style={styles.verse}>“Let us put on the armour of light.” — Romans 13:12</Text>
      <View style={styles.stats}>
        <Text style={styles.stat}>Best score: {best}</Text>
        <Text style={styles.stat}>Talents: {talents}</Text>
        {lastScore != null && <Text style={styles.stat}>Last run: {lastScore}</Text>}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onPlay}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>Play</Text>
      </Pressable>
    </SafeAreaView>
  );
}

export default function App() {
  const [playing, setPlaying] = useState(false);
  const [save, setSave] = useState<SaveData | null>(null);
  const [lastScore, setLastScore] = useState<number | null>(null);

  // Show stored progress on the home screen.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setSave(JSON.parse(raw) as SaveData);
      })
      .catch(() => {});
  }, [playing]);

  return (
    <SafeAreaProvider>
      {playing ? (
        <GameScreen
          onClose={() => setPlaying(false)}
          onSave={setSave}
          onGameOver={(info) => setLastScore(info.score)}
        />
      ) : (
        <HomeScreen
          onPlay={() => setPlaying(true)}
          best={save?.highScore ?? 0}
          talents={save?.talents ?? 0}
          lastScore={lastScore}
        />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  home: {
    flex: 1,
    backgroundColor: '#05060f',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  kicker: {
    color: '#8f93b8',
    fontSize: 13,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  title: {
    color: '#f3d58a',
    fontSize: 36,
    fontWeight: '700',
    marginTop: 8,
  },
  verse: {
    color: '#c9cbe0',
    fontSize: 14,
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 12,
  },
  stats: {
    marginTop: 28,
    alignItems: 'center',
    gap: 4,
  },
  stat: {
    color: '#e8e9f5',
    fontSize: 16,
  },
  button: {
    marginTop: 32,
    backgroundColor: '#e8c26a',
    paddingHorizontal: 48,
    paddingVertical: 14,
    borderRadius: 999,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonText: {
    color: '#1a1530',
    fontSize: 18,
    fontWeight: '700',
  },
  loading: {
    color: '#8f93b8',
    textAlign: 'center',
    marginTop: '60%',
  },
});
