import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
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

export const MoreSettingsScreen: React.FC<{
  data: MobileAppData;
  apiBaseUrl: string;
  themePref: ThemePreference;
  palette: AppPalette;
  syncing: boolean;
  syncNotice: { message: string; tone: 'success' | 'warning' | 'info' } | null;
  onDismissNotice: () => void;
  pinEnabled: boolean;
  onChangeTheme: (pref: ThemePreference) => void;
  onSaveApiUrl: (url: string) => void;
  onFlushQueue: () => void;
  onResetDemoData: () => void;
  onSetPin: (pin: string | null) => void;
  onLockNow: () => void;
}> = ({
  data,
  apiBaseUrl,
  themePref,
  palette,
  syncing,
  syncNotice,
  onDismissNotice,
  pinEnabled,
  onChangeTheme,
  onSaveApiUrl,
  onFlushQueue,
  onResetDemoData,
  onSetPin,
  onLockNow,
}) => {
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<'theme' | 'server' | 'secrets' | 'ops'>('theme');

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
      void Haptics.notificationAsync(
        res.connected ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
      );
    } finally {
      setZohoTestBusy(false);
    }
  };

  const handleSaveUrl = () => {
    const raw = urlDraft.trim();
    if (!raw || /\s/.test(raw) || !raw.includes('.')) {
      if (!/^https?:\/\/localhost(:\d+)?$/i.test(raw)) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setUrlError('Enter a valid URL (e.g. https://... or http://192.168.1.10:3000).');
        return;
      }
    }
    const clean = sanitizeApiBaseUrl(raw);
    setUrlDraft(clean);
    setUrlError(null);
    onSaveApiUrl(clean);
    setSavedNotice(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setProbeStatus(
          `Connected · Readiness ${json.summary.scorePct}% · Postgres ${json.metrics?.postgresReachable ? 'Live' : 'Offline'} · ${json.metrics?.teamMemberCount ?? 1} member(s)`,
        );
      } else {
        setProbeStatus('Server responded, but readiness payload was incomplete.');
      }
    } catch {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setProbeStatus('Could not reach backend URL. Verify HTTPS preset or LAN IP.');
    } finally {
      setProbing(false);
    }
  };

  const handleSavePin = () => {
    if (!isValidPinCode(pinDraft)) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setPinNotice('Enter exactly 4 digits to enable privacy lock.');
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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

  const confirmResetDemo = () => {
    Alert.alert(
      'Reset Sample Data?',
      'This restores default deals, tasks, and clears any queued offline changes on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            onResetDemoData();
          },
        },
      ],
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: palette.bg }}
        contentContainerStyle={{
          paddingTop: Math.max(16, insets.top + 8),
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
          ]}
          value={section}
          onChange={setSection}
          palette={palette}
        />

        {section === 'theme' ? (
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
                      void Haptics.selectionAsync();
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
                      {active ? <Ionicons name="checkmark-circle" size={16} color={palette.cyan} /> : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={[styles.metaLabel, { color: palette.textMuted }]}>
              Active: {palette.label} — {palette.tagline}
            </Text>
          </Card>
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
                  { label: 'Shared HTTPS', url: PRESET_API_URLS.shared },
                  { label: 'Dev HTTPS', url: PRESET_API_URLS.dev },
                  { label: 'LAN Template', url: PRESET_API_URLS.lan },
                ].map((p) => (
                  <TouchableOpacity
                    key={p.label}
                    activeOpacity={0.72}
                    onPress={() => {
                      void Haptics.selectionAsync();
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
                icon="wifi-outline"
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
                icon="cloud-upload-outline"
                disabled={syncing}
                palette={palette}
                onPress={onFlushQueue}
              />
              <SecondaryButton
                label="Reset Sample Data"
                icon="refresh-outline"
                destructive
                palette={palette}
                onPress={confirmResetDemo}
              />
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
                icon="refresh-outline"
                disabled={loadingSecrets}
                palette={palette}
                onPress={() => void loadSecrets()}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label={zohoTestBusy ? 'Testing…' : 'Test Zoho'}
                icon="wifi-outline"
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
                icon="lock-closed-outline"
                palette={palette}
                onPress={handleSavePin}
              />
              {pinEnabled ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <SecondaryButton label="Lock Now" icon="lock-closed" palette={palette} onPress={onLockNow} style={{ flex: 1 }} />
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

            <Card palette={palette}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>On-Device Diagnostics</Text>
              <Text style={[styles.note, { color: palette.textSecondary }]}>
                • Expo SDK 58 managed · Theme: {palette.label}{'\n'}
                • Cached records: {data.deals.length} deals, {data.tasks.length} tasks, {data.meetingHistory.length} meetings{'\n'}
                • Offline queue: {data.queuedSyncCount} pending · PIN Lock: {pinEnabled ? 'Enabled' : 'Off'}{'\n'}
                • Hardware Face ID, APNs Push &amp; WidgetKit require a custom EAS build outside Expo Go.
              </Text>
            </Card>
          </>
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
});
