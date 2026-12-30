import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KarmIcon } from '../design/KarmIcons';
import {
  HAPTIC_INTENSITY_OPTIONS,
  HAPTIC_TOGGLE_OPTIONS,
  previewHapticIntensity,
  previewHapticNotification,
  triggerNotificationHaptic,
  triggerSelectionHaptic,
  type HapticChannel,
  type HapticIntensity,
  type HapticPreferences,
} from '../lib/haptics';
import {
  formatInrCompactMobile,
  MOBILE_TYPOGRAPHY,
  MONO_FONT,
  THEME_OPTIONS,
  type AppPalette,
  type ThemePreference,
} from '../theme';
import { isValidPinCode, sanitizeApiBaseUrl } from '../lib/mobileLogic';
import {
  exportMobileBackupJson,
  fetchMobileSecretsStatus,
  PRESET_API_URLS,
  testZohoConnectionMobile,
  type MobileAppData,
  type MobileSecretsStatus,
} from '../data/mobileStore';
import {
  Card,
  FeedbackBanner,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  SegmentBar,
} from '../components/SharedUi';
import { ReferenceFieldGuide } from '../components/ReferenceFieldGuide';

export const MoreSettingsScreen: React.FC<{
  data: MobileAppData;
  apiBaseUrl: string;
  themePref: ThemePreference;
  hapticPrefs: HapticPreferences;
  palette: AppPalette;
  syncing: boolean;
  syncNotice: { message: string; tone: 'success' | 'warning' | 'info' } | null;
  onDismissNotice: () => void;
  pinEnabled: boolean;
  onChangeTheme: (pref: ThemePreference) => void;
  onChangeHapticPrefs: (prefs: HapticPreferences) => void;
  onSaveApiUrl: (url: string) => void;
  onFlushQueue: () => void;
  onResetDemoData: () => void;
  onSetPin: (pin: string | null) => void;
  onLockNow: () => void;
  liveReady?: boolean;
}> = ({
  data,
  apiBaseUrl,
  themePref,
  hapticPrefs,
  palette,
  syncing,
  syncNotice,
  onDismissNotice,
  pinEnabled,
  onChangeTheme,
  onChangeHapticPrefs,
  onSaveApiUrl,
  onFlushQueue,
  onResetDemoData,
  onSetPin,
  onLockNow,
  liveReady = false,
}) => {
  const [section, setSection] = useState<'theme' | 'server' | 'secrets' | 'ops' | 'references'>('theme');

  // Server state
  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [probeStatus, setProbeStatus] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  // Secrets state (read-only!)
  const [secrets, setSecrets] = useState<MobileSecretsStatus | null>(null);
  const [secretsQuery, setSecretsQuery] = useState('');
  const [loadingSecrets, setLoadingSecrets] = useState(false);
  const [secretsError, setSecretsError] = useState<string | null>(null);
  const [zohoTestBusy, setZohoTestBusy] = useState(false);
  const [zohoTestMessage, setZohoTestMessage] = useState<string | null>(null);

  // PIN state
  const [pinDraft, setPinDraft] = useState('');
  const [pinNotice, setPinNotice] = useState<string | null>(null);

  useEffect(() => {
    setUrlDraft(apiBaseUrl);
    setSecrets(null);
    setZohoTestMessage(null);
  }, [apiBaseUrl]);

  useEffect(() => {
    if (section === 'secrets' && !secrets) {
      void loadSecrets();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, apiBaseUrl]);

  const filteredSections = useMemo(() => {
    if (!secrets) return [];
    const q = secretsQuery.trim().toLowerCase();
    if (!q) return secrets.sections;
    return secrets.sections.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.eyebrow.toLowerCase().includes(q) ||
        s.variables.some((v) => v.key.toLowerCase().includes(q)),
    );
  }, [secrets, secretsQuery]);

  const loadSecrets = async () => {
    setLoadingSecrets(true);
    setSecretsError(null);
    const res = await fetchMobileSecretsStatus(apiBaseUrl);
    if (res) {
      setSecrets(res);
    } else {
      setSecretsError('Could not load server secrets status. Check the Server URL tab.');
    }
    setLoadingSecrets(false);
  };

  const handleTestZoho = async () => {
    setZohoTestBusy(true);
    setZohoTestMessage(null);
    try {
      const res = await testZohoConnectionMobile(apiBaseUrl);
      setZohoTestMessage(res.message);
      triggerNotificationHaptic(res.connected ? 'success' : 'warning');
    } finally {
      setZohoTestBusy(false);
    }
  };

  const handleSaveUrl = () => {
    const raw = urlDraft.trim();
    if (!raw || /\s/.test(raw) || !raw.includes('.')) {
      if (!/^https?:\/\/localhost(:\d+)?$/i.test(raw)) {
        triggerNotificationHaptic('warning');
        setUrlError('Enter a valid URL (e.g. https://... or http://192.168.1.10:3000).');
        return;
      }
    }
    const clean = sanitizeApiBaseUrl(raw);
    setUrlDraft(clean);
    setUrlError(null);
    onSaveApiUrl(clean);
    setSavedNotice(true);
    triggerNotificationHaptic('success');
  };

  const handleTestConnection = async () => {
    setProbing(true);
    setProbeStatus(null);
    const cleanBase = sanitizeApiBaseUrl(urlDraft);
    try {
      const res = await fetch(`${cleanBase}/api/business-os/readiness`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        ok?: boolean;
        summary?: { scorePct: number };
        metrics?: { postgresReachable: boolean; teamMemberCount: number };
      };
      if (json.ok && json.summary) {
        triggerNotificationHaptic('success');
        setProbeStatus(
          `Connected · Readiness ${json.summary.scorePct}% · Postgres ${json.metrics?.postgresReachable ? 'Live' : 'Offline'} · ${json.metrics?.teamMemberCount ?? 1} member(s)`,
        );
      } else {
        setProbeStatus('Server responded, but readiness payload was incomplete.');
      }
    } catch {
      triggerNotificationHaptic('error');
      setProbeStatus('Could not reach backend URL. Verify HTTPS preset or LAN IP.');
    } finally {
      setProbing(false);
    }
  };

  const handleSavePin = () => {
    if (!isValidPinCode(pinDraft)) {
      triggerNotificationHaptic('warning');
      setPinNotice('Enter exactly 4 digits to enable privacy lock.');
      return;
    }
    triggerNotificationHaptic('success');
    onSetPin(pinDraft);
    setPinDraft('');
    setPinNotice('4-digit privacy PIN saved securely on this device.');
  };

  const confirmRemovePin = () => {
    Alert.alert('Remove Privacy PIN?', 'Disable the 4-digit privacy lock screen on this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove PIN',
        style: 'destructive',
        onPress: () => {
          onSetPin(null);
          setPinNotice('Privacy PIN removed.');
        },
      },
    ]);
  };

  const handleExportBackup = async () => {
    try {
      const payload = exportMobileBackupJson(data);
      const stamp = new Date().toISOString().slice(0, 10);
      await Share.share({
        title: `RTA-KARM-Backup-${stamp}.json`,
        message: payload,
      });
      triggerNotificationHaptic('success');
    } catch {
      triggerNotificationHaptic('error');
      Alert.alert('Export Failed', 'Could not open the share sheet for the local JSON backup.');
    }
  };

  const confirmResetDemo = () => {
    Alert.alert(
      'Clear Local Data?',
      'This clears cached workspace data and queued offline changes on this device, then reloads the live Karm Enterprises workspace. It does not delete server or Zoho Books accounts.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Local Data',
          style: 'destructive',
          onPress: () => {
            triggerNotificationHaptic('warning');
            onResetDemoData();
          },
        },
      ],
    );
  };

  const handleToggleMasterHaptics = (enabled: boolean) => {
    const next: HapticPreferences = { ...hapticPrefs, enabled };
    onChangeHapticPrefs(next);
    if (enabled) {
      previewHapticIntensity(next.intensity);
    }
  };

  const handleSelectIntensity = (intensity: HapticIntensity) => {
    onChangeHapticPrefs({ ...hapticPrefs, intensity });
    if (hapticPrefs.enabled) {
      previewHapticIntensity(intensity);
    }
  };

  const handleToggleHapticChannel = (channel: HapticChannel, value: boolean) => {
    const next: HapticPreferences = {
      ...hapticPrefs,
      toggles: {
        ...hapticPrefs.toggles,
        [channel]: value,
      },
    };
    onChangeHapticPrefs(next);
    if (next.enabled && value) {
      previewHapticIntensity(next.intensity);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: palette.bg }}
        contentContainerStyle={{
          paddingTop: 14,
          paddingHorizontal: 16,
          paddingBottom: 36,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        refreshControl={
          <RefreshControl
            refreshing={syncing || loadingSecrets}
            onRefresh={() => {
              if (section === 'secrets') void loadSecrets();
              else onFlushQueue();
            }}
            tintColor={palette.cyan}
          />
        }
      >
        <ScreenHeader
          eyebrow="Control Center · Expo SDK 58"
          titlePrefix="iPhone 16 Pro"
          titleAccent="Settings"
          palette={palette}
        />

        <FeedbackBanner
          message={syncNotice?.message ?? null}
          tone={syncNotice?.tone ?? 'info'}
          palette={palette}
          onDismiss={onDismissNotice}
        />

        <SegmentBar
          options={[
            { key: 'theme', label: 'Theme' },
            { key: 'server', label: 'Server' },
            { key: 'secrets', label: 'Secrets' },
            { key: 'ops', label: 'Ops & PIN' },
            { key: 'references', label: '438 Refs' },
          ]}
          value={section}
          onChange={setSection}
          palette={palette}
        />

        {section === 'theme' ? (
          <>
            <Card palette={palette} style={{ gap: 12 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Workspace Theme &amp; Colors</Text>
              <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                Synced 1:1 with the web app palettes. Switching updates every screen, tab bar, status bar, and chart immediately.
              </Text>
              <View style={styles.themeGrid}>
                {THEME_OPTIONS.map((opt) => {
                  const active = themePref === opt.pref;
                  return (
                    <TouchableOpacity
                      key={opt.pref}
                      activeOpacity={0.75}
                      onPress={() => {
                        triggerSelectionHaptic();
                        onChangeTheme(opt.pref);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${opt.label} theme`}
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.themeCard,
                        {
                          backgroundColor: palette.inset,
                          borderColor: active ? palette.cyan : palette.border,
                        },
                      ]}
                    >
                      <View style={[styles.swatchBar, { backgroundColor: opt.previewBg, borderColor: palette.borderStrong }]}>
                        <View style={[styles.swatchChip, { backgroundColor: opt.previewSurface }]} />
                        <View style={[styles.swatchAccent, { backgroundColor: opt.previewAccent }]} />
                      </View>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.themeName, { color: palette.textPrimary }]}>{opt.label}</Text>
                        {active ? <KarmIcon name="success" size={16} color={palette.cyan} state="success" label="Selected" /> : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={[styles.metaLabel, { color: palette.textMuted }]}>
                Active: {palette.label} — {palette.tagline}
              </Text>
            </Card>

            <Card palette={palette} style={{ gap: 14 }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Haptics &amp; Tactile Feedback</Text>
                  <Text style={[styles.cardSub, { color: palette.textMuted, marginTop: 2 }]}>
                    Customize iPhone Taptic Engine intensity and choose which interactions trigger feedback.
                  </Text>
                </View>
                <Switch
                  value={hapticPrefs.enabled}
                  onValueChange={handleToggleMasterHaptics}
                  trackColor={{ false: palette.inset, true: palette.cyan }}
                  thumbColor={palette.surface}
                  accessibilityRole="switch"
                  accessibilityLabel="Enable haptic feedback"
                  accessibilityState={{ checked: hapticPrefs.enabled }}
                />
              </View>

              <View style={{ gap: 8, opacity: hapticPrefs.enabled ? 1 : 0.5 }}>
                <Text style={[styles.metaLabel, { color: palette.cyan }]}>Haptic Intensity</Text>
                <View style={styles.intensityRow}>
                  {HAPTIC_INTENSITY_OPTIONS.map((opt) => {
                    const active = hapticPrefs.intensity === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        activeOpacity={0.75}
                        disabled={!hapticPrefs.enabled}
                        onPress={() => handleSelectIntensity(opt.key)}
                        accessibilityRole="button"
                        accessibilityLabel={`${opt.label} haptic intensity. ${opt.description}`}
                        accessibilityState={{ selected: active, disabled: !hapticPrefs.enabled }}
                        style={[
                          styles.intensityCard,
                          {
                            backgroundColor: active ? palette.cyanSoft : palette.inset,
                            borderColor: active ? palette.cyan : palette.border,
                          },
                        ]}
                      >
                        <Text style={[styles.intensityLabel, { color: active ? palette.cyan : palette.textPrimary }]}>
                          {opt.label}
                        </Text>
                        <Text style={[styles.intensityDesc, { color: palette.textMuted }]} numberOfLines={2}>
                          {opt.description}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 8, opacity: hapticPrefs.enabled ? 1 : 0.5 }}>
                <Text style={[styles.metaLabel, { color: palette.violet }]}>Feedback Toggles</Text>
                {HAPTIC_TOGGLE_OPTIONS.map((opt) => {
                  const checked = hapticPrefs.toggles[opt.key];
                  return (
                    <View
                      key={opt.key}
                      style={[
                        styles.toggleRow,
                        { backgroundColor: palette.inset, borderColor: palette.border },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.themeName, { color: palette.textPrimary }]}>{opt.label}</Text>
                        <Text style={[styles.cardSub, { color: palette.textMuted, fontSize: 12, marginTop: 1 }]}>
                          {opt.description}
                        </Text>
                      </View>
                      <Switch
                        value={checked}
                        disabled={!hapticPrefs.enabled}
                        onValueChange={(val) => handleToggleHapticChannel(opt.key, val)}
                        trackColor={{ false: palette.raised, true: palette.violet }}
                        thumbColor={palette.surface}
                        accessibilityRole="switch"
                        accessibilityLabel={opt.label}
                        accessibilityState={{ checked, disabled: !hapticPrefs.enabled }}
                      />
                    </View>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <SecondaryButton
                  label="Test Tap"
                  icon="pulse"
                  disabled={!hapticPrefs.enabled}
                  palette={palette}
                  onPress={() => previewHapticIntensity(hapticPrefs.intensity)}
                  style={{ flex: 1 }}
                />
                <SecondaryButton
                  label="Test Alert"
                  icon="notifications"
                  disabled={!hapticPrefs.enabled}
                  palette={palette}
                  onPress={() => previewHapticNotification('success')}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          </>
        ) : null}

        {section === 'server' ? (
          <>
            <Card palette={palette} style={{ gap: 10 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Backend Server URL</Text>
              <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                Tap a preset below for Expo Go on 5G/Wi-Fi, or enter your computer&apos;s LAN IP (never localhost on a physical iPhone).
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[
                  { label: 'Configured HTTPS', url: PRESET_API_URLS.shared },
                  { label: 'LAN Template', url: PRESET_API_URLS.lan },
                ]
                  .filter((p) => Boolean(p.url))
                  .map((p) => (
                  <TouchableOpacity
                    key={p.label}
                    activeOpacity={0.72}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setUrlDraft(p.url);
                      setUrlError(null);
                      setSavedNotice(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${p.label} URL preset`}
                    style={[styles.presetBtn, { backgroundColor: palette.inset, borderColor: palette.borderStrong }]}
                  >
                    <Text style={[styles.presetText, { color: palette.cyan }]}>{p.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                value={urlDraft}
                onChangeText={(t) => {
                  setUrlDraft(t);
                  setUrlError(null);
                  setSavedNotice(false);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                accessibilityLabel="Backend server URL"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.inset,
                    borderColor: urlError ? palette.rose : palette.border,
                    color: palette.textPrimary,
                  },
                ]}
              />
              {urlError ? <Text style={[styles.cardSub, { color: palette.rose }]}>{urlError}</Text> : null}
              <PrimaryButton
                label={savedNotice ? 'Saved Server URL' : 'Save Server URL'}
                palette={palette}
                onPress={handleSaveUrl}
              />
              <SecondaryButton
                label={probing ? 'Checking Live Backend…' : 'Test Live Connection'}
                icon="sync"
                disabled={probing}
                palette={palette}
                onPress={() => void handleTestConnection()}
              />
              {probeStatus ? (
                <Text style={[styles.cardSub, { color: palette.cyan }]}>{probeStatus}</Text>
              ) : null}
            </Card>

            <Card palette={palette} style={{ gap: 10 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Offline Cache &amp; Sync Queue</Text>
              <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                Queued mutations: {data.queuedSyncCount} · Last synced:{' '}
                {data.lastSyncedAt ? new Date(data.lastSyncedAt).toLocaleTimeString() : 'Local cache'}
              </Text>
              <SecondaryButton
                label={syncing ? 'Syncing…' : 'Flush Sync Queue Now'}
                icon="upload"
                disabled={syncing}
                palette={palette}
                onPress={onFlushQueue}
              />
              <SecondaryButton
                label="Export Backup JSON"
                icon="download"
                palette={palette}
                onPress={() => void handleExportBackup()}
              />
              <SecondaryButton
                label="Clear Local Data & Reload Live"
                icon="refresh"
                destructive
                palette={palette}
                onPress={confirmResetDemo}
              />
              <Text style={[styles.cardSub, { color: palette.textMuted, fontSize: 12 }]}>
                Clears this device&apos;s cached workspace and offline queue only. Server/Zoho account deletion is managed in the web workspace.
              </Text>
            </Card>
          </>
        ) : null}

        {section === 'secrets' ? (
          <Card palette={palette} style={{ gap: 12 }}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Zoho &amp; AI Keys Status</Text>
                <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                  Only your 4 Zoho codes are needed (plus optional AI agent keys). Everything else is auto-managed on the server.
                </Text>
              </View>
              {loadingSecrets ? <ActivityIndicator size="small" color={palette.cyan} /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <SecondaryButton
                label={loadingSecrets ? 'Checking…' : 'Refresh'}
                icon="refresh"
                disabled={loadingSecrets}
                palette={palette}
                onPress={() => void loadSecrets()}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label={zohoTestBusy ? 'Testing…' : 'Test Zoho'}
                icon="sync"
                loading={zohoTestBusy}
                palette={palette}
                onPress={() => void handleTestZoho()}
                style={{ flex: 1 }}
              />
            </View>
            {zohoTestMessage ? (
              <Text style={[styles.cardSub, { color: palette.cyan }]}>{zohoTestMessage}</Text>
            ) : secrets?.zohoConnection && (secrets.zohoConnection.connected || (secrets.zohoConnection.errorCode && secrets.zohoConnection.errorCode !== 'missing_keys')) ? (
              <Text
                style={[
                  styles.cardSub,
                  { color: secrets.zohoConnection.connected ? palette.emerald : palette.amber },
                ]}
              >
                {secrets.zohoConnection.connected && secrets.zohoConnection.organizationName
                  ? `Connected live to ${secrets.zohoConnection.organizationName}${secrets.zohoConnection.currencyCode ? ` (${secrets.zohoConnection.currencyCode})` : ''}`
                  : secrets.zohoConnection.message}
              </Text>
            ) : null}
            {secretsError ? <Text style={[styles.cardSub, { color: palette.rose }]}>{secretsError}</Text> : null}
            {secrets ? (
              <>
                <TextInput
                  value={secretsQuery}
                  onChangeText={setSecretsQuery}
                  placeholder="Filter key name (e.g. ZOHO, GEMINI, OPENAI)…"
                  placeholderTextColor={palette.textMuted}
                  accessibilityLabel="Filter secret sections"
                  style={[
                    styles.input,
                    { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary },
                  ]}
                />
                <View style={styles.rowBetween}>
                  <Text style={[styles.metaLabel, { color: palette.cyan }]}>
                    Zoho: {secrets.totals.zohoOauthConfigured}/{secrets.totals.zohoRequiredTotal ?? 4} · AI: {secrets.totals.aiProvidersConfigured}
                  </Text>
                  <Text style={[styles.metaLabel, { color: secrets.totals.requiredMissing > 0 ? palette.amber : palette.emerald }]}>
                    {secrets.totals.requiredMissing === 0 ? 'Ready' : `${secrets.totals.requiredMissing} Zoho missing`}
                  </Text>
                </View>
                {filteredSections.map((sec) => {
                  const setCount = sec.variables.filter((v) => v.configured).length;
                  return (
                    <View key={sec.id} style={[styles.secretRow, { backgroundColor: palette.inset, borderColor: palette.border }]}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.themeName, { color: palette.textPrimary, flex: 1 }]}>{sec.title}</Text>
                        <Text style={[styles.metaLabel, { color: setCount > 0 ? palette.emerald : palette.textMuted }]}>
                          {setCount}/{sec.variables.length}
                        </Text>
                      </View>
                      <Text style={[styles.cardSub, { marginTop: 2, color: palette.textMuted }]}>{sec.eyebrow}</Text>
                    </View>
                  );
                })}
                {secrets.autoManaged && secrets.autoManaged.length > 0 ? (
                  <Text style={[styles.cardSub, { color: palette.textMuted, marginTop: 4 }]}>
                    Auto-managed: {secrets.autoManaged.map((item) => item.label).join(', ')}.
                  </Text>
                ) : null}
              </>
            ) : null}
          </Card>
        ) : null}

        {section === 'ops' ? (
          <>
            <Card palette={palette} style={{ gap: 10 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Local Privacy PIN Lock</Text>
              <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                Stored securely in Expo SecureStore on your iPhone. Hardware Face ID requires a custom EAS build outside Expo Go.
              </Text>
              <TextInput
                value={pinDraft}
                onChangeText={(t) => {
                  setPinDraft(t.replace(/\D/g, '').slice(0, 4));
                  setPinNotice(null);
                }}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                placeholder="Set 4-digit PIN"
                placeholderTextColor={palette.textMuted}
                accessibilityLabel="New 4-digit privacy PIN"
                style={[
                  styles.input,
                  { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary },
                ]}
              />
              <PrimaryButton
                label={pinEnabled ? 'Update PIN' : 'Enable PIN Lock'}
                icon="lock"
                palette={palette}
                onPress={handleSavePin}
              />
              {pinEnabled ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <SecondaryButton label="Lock Now" icon="lock" palette={palette} onPress={onLockNow} style={{ flex: 1 }} />
                  <SecondaryButton
                    label="Remove PIN"
                    destructive
                    palette={palette}
                    onPress={confirmRemovePin}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : null}
              {pinNotice ? <Text style={[styles.cardSub, { color: palette.cyan }]}>{pinNotice}</Text> : null}
            </Card>

            <Card palette={palette} style={{ gap: 10 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Operations Snapshot</Text>
              <Text style={[styles.metaLabel, { color: palette.cyan }]}>Clients ({data.operations.clients.length})</Text>
              {data.operations.clients.map((c) => (
                <View key={c.id} style={styles.rowBetween}>
                  <Text style={[styles.cardSub, { color: palette.textPrimary }]}>{c.name} · {c.city}</Text>
                  <Text style={[styles.metaLabel, { color: palette.textSecondary }]}>{formatInrCompactMobile(c.outstandingInr)}</Text>
                </View>
              ))}
              <Text style={[styles.metaLabel, { color: palette.rose, marginTop: 6 }]}>Vendors ({data.operations.vendors.length})</Text>
              {data.operations.vendors.map((v) => (
                <View key={v.id} style={styles.rowBetween}>
                  <Text style={[styles.cardSub, { color: palette.textPrimary, flex: 1 }]} numberOfLines={1}>{v.name}</Text>
                  <Text style={[styles.metaLabel, { color: palette.textSecondary }]}>{formatInrCompactMobile(v.payableInr)}</Text>
                </View>
              ))}
              <Text style={[styles.metaLabel, { color: palette.violet, marginTop: 6 }]}>Fleet ({data.operations.fleet.length})</Text>
              {data.operations.fleet.map((f) => (
                <View key={f.id} style={styles.rowBetween}>
                  <Text style={[styles.cardSub, { color: palette.textPrimary, flex: 1 }]} numberOfLines={1}>{f.unit}</Text>
                  <Text style={[styles.metaLabel, { color: f.status === 'On route' ? palette.emerald : palette.amber }]}>{f.status}</Text>
                </View>
              ))}
              <Text style={[styles.metaLabel, { color: palette.amber, marginTop: 6 }]}>Materials ({data.operations.materials.length})</Text>
              {data.operations.materials.map((m) => (
                <View key={m.id} style={styles.rowBetween}>
                  <Text style={[styles.cardSub, { color: palette.textPrimary }]}>{m.name}</Text>
                  <Text style={[styles.metaLabel, { color: palette.textMuted }]}>{m.stockLabel}</Text>
                </View>
              ))}
            </Card>

            <Card palette={palette} style={{ gap: 8 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>On-Device Diagnostics</Text>
              {!data.lastSyncedAt ? (
                <View
                  style={{
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: palette.amber,
                    backgroundColor: palette.inset,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                  }}
                >
                  <Text style={[styles.metaLabel, { color: palette.amber }]}>
                    Offline Sample Data Active
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.textMuted, fontSize: 12, marginTop: 2 }]}>
                    Showing bundled sample books until connected and synced with your live server.
                  </Text>
                </View>
              ) : null}
              <Text style={[styles.note, { color: palette.textSecondary, marginTop: 0 }]}>
                • Expo SDK 58 managed · Theme: {palette.label}{'\n'}
                • Haptics: {hapticPrefs.enabled ? `${hapticPrefs.intensity.toUpperCase()} intensity` : 'Off'}{'\n'}
                • Cached records: {data.deals.length} deals, {data.tasks.length} tasks, {data.meetingHistory.length} meetings{'\n'}
                • Offline queue: {data.queuedSyncCount} pending · PIN Lock: {pinEnabled ? 'Enabled (SHA-256 salted)' : 'Off'}{'\n'}
                • Hardware Face ID, APNs Push &amp; WidgetKit require a custom EAS build outside Expo Go.
              </Text>
            </Card>
          </>
        ) : null}

        {section === 'references' ? (
          <ReferenceFieldGuide data={data} palette={palette} liveReady={liveReady} />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  cardTitle: { ...MOBILE_TYPOGRAPHY.sectionTitle },
  cardSub: { ...MOBILE_TYPOGRAPHY.supporting },
  metaLabel: { ...MOBILE_TYPOGRAPHY.metadata },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeCard: { width: '48%', borderRadius: 14, borderWidth: 1.5, padding: 10, gap: 8 },
  swatchBar: { height: 42, borderRadius: 10, borderWidth: 1, flexDirection: 'row', alignItems: 'center', padding: 6, gap: 6 },
  swatchChip: { flex: 1, height: '100%', borderRadius: 6 },
  swatchAccent: { width: 18, height: '100%', borderRadius: 6 },
  themeName: { ...MOBILE_TYPOGRAPHY.cardTitle, fontSize: 13.5 },
  presetBtn: { minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  presetText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12 },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: MONO_FONT,
    fontSize: 12.5,
  },
  secretRow: { borderRadius: 12, borderWidth: 1, padding: 12 },
  note: { ...MOBILE_TYPOGRAPHY.supporting, lineHeight: 20, marginTop: 8 },
  intensityRow: { flexDirection: 'row', gap: 8 },
  intensityCard: {
    flex: 1,
    minHeight: 62,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 10,
    justifyContent: 'center',
    gap: 2,
  },
  intensityLabel: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 13 },
  intensityDesc: { ...MOBILE_TYPOGRAPHY.supporting, fontSize: 11, lineHeight: 14 },
  toggleRow: {
    minHeight: 58,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
