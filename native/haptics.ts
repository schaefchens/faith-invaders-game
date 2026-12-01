import { Platform, Vibration } from 'react-native';
import type { HapticStyle } from './protocol';

/** Receives haptic requests from the game. */
export type HapticHandler = (style: HapticStyle) => void;

/** Minimum gap between two haptics of the same "tick" class (selection / light), in ms. */
const TICK_THROTTLE_MS = 35;
/** Minimum gap between stronger haptics, in ms. */
const STRONG_THROTTLE_MS = 60;

function isTick(style: HapticStyle): boolean {
  return style === 'selection' || style === 'light';
}

/**
 * Wraps a haptic handler with throttling so rapid-fire events (e.g. one shot per tap)
 * do not flood the vibration motor.
 */
export function throttleHaptics(handler: HapticHandler): HapticHandler {
  let lastTick = 0;
  let lastStrong = 0;
  return (style) => {
    const now = Date.now();
    if (isTick(style)) {
      if (now - lastTick < TICK_THROTTLE_MS || now - lastStrong < TICK_THROTTLE_MS) return;
      lastTick = now;
    } else {
      if (now - lastStrong < STRONG_THROTTLE_MS) return;
      lastStrong = now;
    }
    try {
      handler(style);
    } catch {
      // Haptics must never break the game.
    }
  };
}

/** Android vibration durations (ms) or patterns ([wait, vibrate, wait, vibrate, ...]). */
const ANDROID_PATTERNS: Record<HapticStyle, number | number[]> = {
  selection: 8,
  light: 14,
  medium: 24,
  heavy: 40,
  success: [0, 18, 60, 28],
  warning: [0, 30, 70, 30],
  error: [0, 45, 60, 45, 60, 60],
};

/**
 * Default adapter built on React Native's `Vibration` API (no extra dependencies).
 *
 * - Android: short durations / patterns per style. Requires the
 *   `android.permission.VIBRATE` permission in AndroidManifest.xml (Expo adds it automatically).
 * - iOS: `Vibration` ignores durations and always buzzes for ~400 ms, which is far too strong
 *   for per-shot feedback, so only `error` (life lost) vibrates. Use `createExpoHaptics` or
 *   `createRNHapticFeedback` for proper Taptic Engine feedback on iOS.
 */
export function createVibrationHaptics(): HapticHandler {
  return throttleHaptics((style) => {
    if (Platform.OS === 'android') {
      Vibration.vibrate(ANDROID_PATTERNS[style]);
    } else if (Platform.OS === 'ios') {
      if (style === 'error') Vibration.vibrate();
    }
  });
}

/** Minimal structural type of the `expo-haptics` module (pass `import * as Haptics from 'expo-haptics'`). */
export interface ExpoHapticsModule {
  selectionAsync(): Promise<void>;
  impactAsync(style?: any): Promise<void>;
  notificationAsync(type?: any): Promise<void>;
  ImpactFeedbackStyle: { Light: any; Medium: any; Heavy: any };
  NotificationFeedbackType: { Success: any; Warning: any; Error: any };
}

/**
 * Haptics via `expo-haptics`:
 * ```ts
 * import * as Haptics from 'expo-haptics';
 * <FaithInvaders onHaptic={createExpoHaptics(Haptics)} />
 * ```
 */
export function createExpoHaptics(Haptics: ExpoHapticsModule): HapticHandler {
  const swallow = (p: Promise<void> | undefined) => {
    if (p && typeof p.catch === 'function') p.catch(() => {});
  };
  return throttleHaptics((style) => {
    switch (style) {
      case 'selection':
        swallow(Haptics.selectionAsync());
        break;
      case 'light':
        swallow(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
        break;
      case 'medium':
        swallow(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
        break;
      case 'heavy':
        swallow(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
        break;
      case 'success':
        swallow(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
        break;
      case 'warning':
        swallow(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
        break;
      case 'error':
        swallow(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
        break;
    }
  });
}

/** Minimal structural type of `react-native-haptic-feedback` (default export). */
export interface RNHapticFeedbackModule {
  trigger(type: string, options?: { enableVibrateFallback?: boolean; ignoreAndroidSystemSettings?: boolean }): void;
}

const RN_HAPTIC_FEEDBACK_TYPES: Record<HapticStyle, string> = {
  selection: 'selection',
  light: 'impactLight',
  medium: 'impactMedium',
  heavy: 'impactHeavy',
  success: 'notificationSuccess',
  warning: 'notificationWarning',
  error: 'notificationError',
};

/**
 * Haptics via `react-native-haptic-feedback`:
 * ```ts
 * import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
 * <FaithInvaders onHaptic={createRNHapticFeedback(ReactNativeHapticFeedback)} />
 * ```
 */
export function createRNHapticFeedback(
  module: RNHapticFeedbackModule,
  options: { enableVibrateFallback?: boolean; ignoreAndroidSystemSettings?: boolean } = {
    enableVibrateFallback: false,
    ignoreAndroidSystemSettings: false,
  },
): HapticHandler {
  return throttleHaptics((style) => {
    module.trigger(RN_HAPTIC_FEEDBACK_TYPES[style], options);
  });
}
