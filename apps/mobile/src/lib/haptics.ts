import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import {
  DEFAULT_HAPTIC_PREFERENCES,
  HAPTIC_INTENSITY_OPTIONS,
  HAPTIC_TOGGLE_OPTIONS,
  HAPTICS_STORAGE_KEY,
  normalizeHapticPreferences,
  resolveImpactLevel,
  shouldFireHaptic,
  type HapticChannel,
  type HapticImpactRole,
  type HapticIntensity,
  type HapticNotificationRole,
  type HapticPreferences,
} from './hapticPrefs';

export {
  DEFAULT_HAPTIC_PREFERENCES,
  HAPTIC_INTENSITY_OPTIONS,
  HAPTIC_TOGGLE_OPTIONS,
  HAPTICS_STORAGE_KEY,
  normalizeHapticPreferences,
  resolveImpactLevel,
  shouldFireHaptic,
  type HapticChannel,
  type HapticImpactRole,
  type HapticIntensity,
  type HapticNotificationRole,
  type HapticPreferences,
};

function toExpoImpactStyle(level: 'light' | 'medium' | 'heavy'): Haptics.ImpactFeedbackStyle {
  if (level === 'heavy') return Haptics.ImpactFeedbackStyle.Heavy;
  if (level === 'medium') return Haptics.ImpactFeedbackStyle.Medium;
  return Haptics.ImpactFeedbackStyle.Light;
}

function toExpoNotificationType(role: HapticNotificationRole): Haptics.NotificationFeedbackType {
  if (role === 'error') return Haptics.NotificationFeedbackType.Error;
  if (role === 'warning') return Haptics.NotificationFeedbackType.Warning;
  return Haptics.NotificationFeedbackType.Success;
}

let activePreferences: HapticPreferences = {
  ...DEFAULT_HAPTIC_PREFERENCES,
  toggles: { ...DEFAULT_HAPTIC_PREFERENCES.toggles },
};

export function setActiveHapticPreferences(prefs: HapticPreferences): void {
  activePreferences = normalizeHapticPreferences(prefs);
}

export function getActiveHapticPreferences(): HapticPreferences {
  return activePreferences;
}

export async function loadHapticPreferences(): Promise<HapticPreferences> {
  try {
    const raw = await AsyncStorage.getItem(HAPTICS_STORAGE_KEY);
    if (!raw) return activePreferences;
    const parsed = normalizeHapticPreferences(JSON.parse(raw));
    activePreferences = parsed;
    return parsed;
  } catch {
    return activePreferences;
  }
}

export async function saveHapticPreferences(prefs: HapticPreferences): Promise<HapticPreferences> {
  const normalized = normalizeHapticPreferences(prefs);
  activePreferences = normalized;
  try {
    await AsyncStorage.setItem(HAPTICS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    /* keep active in-memory preferences even if storage write fails */
  }
  return normalized;
}

export function triggerSelectionHaptic(channel: HapticChannel = 'selection'): void {
  if (!shouldFireHaptic(activePreferences, channel)) return;
  if (activePreferences.intensity === 'heavy') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    return;
  }
  void Haptics.selectionAsync().catch(() => {});
}

export function triggerImpactHaptic(
  role: HapticImpactRole = 'soft',
  channel: HapticChannel = 'actions',
): void {
  if (!shouldFireHaptic(activePreferences, channel)) return;
  const level = resolveImpactLevel(activePreferences.intensity, role);
  void Haptics.impactAsync(toExpoImpactStyle(level)).catch(() => {});
}

export function triggerNotificationHaptic(
  role: HapticNotificationRole,
  channel: HapticChannel = 'notifications',
): void {
  if (!shouldFireHaptic(activePreferences, channel)) return;
  void Haptics.notificationAsync(toExpoNotificationType(role)).catch(() => {});
}

export function previewHapticIntensity(intensity: HapticIntensity): void {
  if (!activePreferences.enabled) return;
  const level = resolveImpactLevel(intensity, 'standard');
  void Haptics.impactAsync(toExpoImpactStyle(level)).catch(() => {});
}

export function previewHapticNotification(role: HapticNotificationRole = 'success'): void {
  if (!activePreferences.enabled) return;
  void Haptics.notificationAsync(toExpoNotificationType(role)).catch(() => {});
}
