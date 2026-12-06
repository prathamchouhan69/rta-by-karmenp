import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { MOBILE_TYPOGRAPHY, MONO_FONT, type AppPalette, type ThemePreference } from '../theme';
import type { MobileAppData } from '../data/mobileStore';

export const MoreSettingsScreen: React.FC<{
  data: MobileAppData;
  apiBaseUrl: string;
  themePref: ThemePreference;
  palette: AppPalette;
  onChangeTheme: (pref: ThemePreference) => void;
  onSaveApiUrl: (url: string) => void;
  onFlushQueue: () => void;
}> = ({ data, apiBaseUrl, themePref, palette, onChangeTheme, onSaveApiUrl, onFlushQueue }) => {
  const insets = useSafeAreaInsets();
  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);
  const [savedNotice, setSavedNotice] = useState(false);
  const [probeStatus, setProbeStatus] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  const handleTestConnection = async () => {
    setProbing(true);
    setProbeStatus(null);
    try {
      const cleanBase = urlDraft.trim().replace(/\/+$/, '');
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
          `Connected · Readiness ${json.summary.scorePct}% · Postgres ${json.metrics?.postgresReachable ? 'Live' : 'Offline'} · ${json.metrics?.teamMemberCount ?? 1} RBAC member(s)`,
        );
      } else {
        setProbeStatus('Server responded but readiness payload was incomplete.');
      }
    } catch {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setProbeStatus('Could not reach backend URL. Verify LAN IP / public URL and try again.');
    } finally {
      setProbing(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{
        paddingTop: Math.max(16, insets.top + 8),
        paddingHorizontal: 16,
        paddingBottom: 36,
        gap: 14,
      }}
    >
      <View>
        <Text style={[styles.eyebrow, { color: palette.cyan }]}>SETTINGS &amp; EXPO GO DIAGNOSTICS</Text>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          iPhone 16 Pro <Text style={MOBILE_TYPOGRAPHY.editorialAccent}>Companion</Text>
        </Text>
      </View>

      {/* Appearance Selector */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Appearance</Text>
        <Text style={[styles.cardSub, { color: palette.textMuted }]}>
          Matches iOS System Dark/Light mode automatically or override manually.
        </Text>
        <View style={[styles.segment, { backgroundColor: palette.inset, borderColor: palette.border }]}>
          {(['system', 'dark', 'light'] as const).map((pref) => {
            const active = themePref === pref;
            return (
              <TouchableOpacity
                key={pref}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onChangeTheme(pref);
                }}
                style={[styles.segBtn, active && { backgroundColor: palette.cyanSoft, borderColor: palette.cyan }]}
              >
                <Text style={[styles.segText, { color: active ? palette.cyan : palette.textMuted }]}>
                  {pref.charAt(0).toUpperCase() + pref.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Backend API URL for LAN / Tunnel */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Backend Server URL</Text>
        <Text style={[styles.cardSub, { color: palette.textMuted }]}>
          Point to your LAN IP (e.g. http://192.168.1.10:3000) or public URL when running in Expo Go on a physical iPhone 16 Pro.
        </Text>
        <TextInput
          value={urlDraft}
          onChangeText={(t) => {
            setUrlDraft(t);
            setSavedNotice(false);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={[
            styles.input,
            { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary },
          ]}
        />
        <TouchableOpacity
          onPress={() => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            onSaveApiUrl(urlDraft);
            setSavedNotice(true);
          }}
          style={[styles.btn, { backgroundColor: palette.cyan }]}
        >
          <Text style={styles.btnText}>{savedNotice ? 'Saved Server URL' : 'Save Server URL'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => void handleTestConnection()}
          disabled={probing}
          style={[styles.outlineBtn, { borderColor: palette.borderStrong, opacity: probing ? 0.6 : 1 }]}
        >
          <Text style={[styles.outlineBtnText, { color: palette.textPrimary }]}>
            {probing ? 'Checking Live Backend…' : 'Test Live Connection & Readiness'}
          </Text>
        </TouchableOpacity>
        {probeStatus ? (
          <Text style={[styles.cardSub, { color: palette.cyan, marginTop: 8 }]}>{probeStatus}</Text>
        ) : null}
      </View>

      {/* Offline Queue & Sync */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Offline Cache &amp; Sync Queue</Text>
        <Text style={[styles.cardSub, { color: palette.textMuted }]}>
          Queued mutations: {data.queuedSyncCount} · Last synced: {data.lastSyncedAt ? new Date(data.lastSyncedAt).toLocaleTimeString() : 'Cached locally'}
        </Text>
        <TouchableOpacity
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onFlushQueue();
          }}
          style={[styles.outlineBtn, { borderColor: palette.borderStrong }]}
        >
          <Text style={[styles.outlineBtnText, { color: palette.textPrimary }]}>Flush Sync Queue Now</Text>
        </TouchableOpacity>
      </View>

      {/* Expo Go Compatibility Guarantees */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Expo Go Compatibility Notes</Text>
        <Text style={[styles.note, { color: palette.textSecondary }]}>
          • 100% Expo SDK 52 managed modules — zero custom native builds required.{'\n'}
          • Safe Area &amp; Dynamic Island insets handled via react-native-safe-area-context.{'\n'}
          • Remote APNs push &amp; WidgetKit Live Activities are intentionally omitted in Expo Go in favor of in-app alerts and foreground auto-sync.
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  eyebrow: { ...MOBILE_TYPOGRAPHY.eyebrow },
  title: { ...MOBILE_TYPOGRAPHY.pageTitle, marginTop: 3 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  cardTitle: { ...MOBILE_TYPOGRAPHY.sectionTitle },
  cardSub: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 4 },
  segment: { flexDirection: 'row', borderRadius: 12, borderWidth: 1, padding: 3, marginTop: 12 },
  segBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12.5 },
  input: {
    marginTop: 12,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: MONO_FONT,
    fontSize: 12.5,
  },
  btn: { marginTop: 12, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnText: { ...MOBILE_TYPOGRAPHY.cta, color: '#041016' },
  outlineBtn: {
    marginTop: 12,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: { ...MOBILE_TYPOGRAPHY.cta, fontWeight: '600' },
  note: { ...MOBILE_TYPOGRAPHY.supporting, lineHeight: 20, marginTop: 8 },
});
