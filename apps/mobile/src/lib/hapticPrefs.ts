export type HapticIntensity = 'light' | 'medium' | 'heavy';
export type HapticChannel = 'selection' | 'actions' | 'notifications' | 'keypad';
export type HapticImpactRole = 'soft' | 'standard' | 'strong';
export type HapticNotificationRole = 'success' | 'warning' | 'error';

export interface HapticPreferences {
  enabled: boolean;
  intensity: HapticIntensity;
  toggles: {
    selection: boolean;
    actions: boolean;
    notifications: boolean;
    keypad: boolean;
  };
}

export const HAPTICS_STORAGE_KEY = 'karm_mobile_haptics_v1';

export const DEFAULT_HAPTIC_PREFERENCES: HapticPreferences = {
  enabled: true,
  intensity: 'medium',
  toggles: {
    selection: true,
    actions: true,
    notifications: true,
    keypad: true,
  },
};

export const HAPTIC_INTENSITY_OPTIONS: ReadonlyArray<{
  key: HapticIntensity;
  label: string;
  description: string;
}> = [
  { key: 'light', label: 'Light', description: 'Subtle crisp taps' },
  { key: 'medium', label: 'Medium', description: 'Balanced iPhone feel' },
  { key: 'heavy', label: 'Heavy', description: 'Firm tactile response' },
];

export const HAPTIC_TOGGLE_OPTIONS: ReadonlyArray<{
  key: HapticChannel;
  label: string;
  description: string;
}> = [
  {
    key: 'selection',
    label: 'Navigation & Selection',
    description: 'Tabs, segments, filters, theme cards & checkboxes',
  },
  {
    key: 'actions',
    label: 'Actions & Controls',
    description: 'Buttons, deal stage advances, add, delete & lock',
  },
  {
    key: 'notifications',
    label: 'Alerts & Outcomes',
    description: 'Success, warning, error & sync status pulses',
  },
  {
    key: 'keypad',
    label: 'Privacy PIN Keypad',
    description: 'Digit entry, backspace & unlock feedback',
  },
];

export function normalizeHapticPreferences(raw: unknown): HapticPreferences {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_HAPTIC_PREFERENCES,
      toggles: { ...DEFAULT_HAPTIC_PREFERENCES.toggles },
    };
  }
  const obj = raw as Record<string, unknown>;
  const togglesObj =
    obj.toggles && typeof obj.toggles === 'object' ? (obj.toggles as Record<string, unknown>) : {};
  const intensity: HapticIntensity =
    obj.intensity === 'light' || obj.intensity === 'medium' || obj.intensity === 'heavy'
      ? obj.intensity
      : DEFAULT_HAPTIC_PREFERENCES.intensity;

  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_HAPTIC_PREFERENCES.enabled,
    intensity,
    toggles: {
      selection:
        typeof togglesObj.selection === 'boolean'
          ? togglesObj.selection
          : DEFAULT_HAPTIC_PREFERENCES.toggles.selection,
      actions:
        typeof togglesObj.actions === 'boolean'
          ? togglesObj.actions
          : DEFAULT_HAPTIC_PREFERENCES.toggles.actions,
      notifications:
        typeof togglesObj.notifications === 'boolean'
          ? togglesObj.notifications
          : DEFAULT_HAPTIC_PREFERENCES.toggles.notifications,
      keypad:
        typeof togglesObj.keypad === 'boolean'
          ? togglesObj.keypad
          : DEFAULT_HAPTIC_PREFERENCES.toggles.keypad,
    },
  };
}

export function shouldFireHaptic(prefs: HapticPreferences, channel: HapticChannel): boolean {
  return Boolean(prefs.enabled && prefs.toggles[channel]);
}

export function resolveImpactLevel(
  intensity: HapticIntensity,
  role: HapticImpactRole,
): 'light' | 'medium' | 'heavy' {
  if (intensity === 'light') {
    return role === 'strong' ? 'medium' : 'light';
  }
  if (intensity === 'heavy') {
    return role === 'soft' ? 'medium' : 'heavy';
  }
  if (role === 'soft') return 'light';
  if (role === 'strong') return 'heavy';
  return 'medium';
}
