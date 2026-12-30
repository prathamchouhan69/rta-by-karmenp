import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, TouchableOpacity, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { DarkTheme, DefaultTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { KarmIcon, type KarmIconName } from './src/design/KarmIcons';
import {
  DEFAULT_HAPTIC_PREFERENCES,
  loadHapticPreferences,
  saveHapticPreferences,
  triggerNotificationHaptic,
  triggerSelectionHaptic,
  type HapticPreferences,
} from './src/lib/haptics';
import {
  MOBILE_TYPOGRAPHY,
  resolvePalette,
  SIGNAL_PALETTE,
  type ThemePreference,
} from './src/theme';
import { computeNextStage } from './src/lib/mobileLogic';
import type { User } from 'firebase/auth';
import {
  clearCachedMobileData,
  DEFAULT_MOBILE_DATA,
  enqueueOfflineSyncMobile,
  flushOfflineSyncMobile,
  loadApiBaseUrl,
  loadLiveMobileWorkspace,
  loadThemePreference,
  PRESET_API_URLS,
  saveApiBaseUrl,
  saveStoredPin,
  saveThemePreference,
  type MobileAppData,
  type MobileDeal,
  type MobileMeetingExtraction,
} from './src/data/mobileStore';
import { authorizedFetch, signOutUser, subscribeAuthState } from './src/lib/firebaseAuth';
import { AuthSignInScreen } from './src/screens/AuthSignInScreen';
import { MobileLiveHeader } from './src/components/MobileLiveHeader';
import { useMobileLiveChannel } from './src/lib/useMobileLiveChannel';
import { BiHomeScreen } from './src/screens/BiHomeScreen';
import { FluxAiScreen } from './src/screens/FluxAiScreen';
import { PipelineScreen } from './src/screens/PipelineScreen';
import { MeetingsScreen } from './src/screens/MeetingsScreen';
import { MoreSettingsScreen } from './src/screens/MoreSettingsScreen';

type RootTabParamList = {
  BIHome: undefined;
  FluxAI: undefined;
  Pipeline: { initialView?: 'deals' | 'money' } | undefined;
  Meetings: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

class MobileErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorShell}>
          <Text style={styles.errorHeading}>Something went wrong</Text>
          <Text style={styles.errorBody}>{this.state.message}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [fontsLoaded] = useFonts({
    SpaceGrotesk: require('./assets/fonts/SpaceGrotesk.ttf'),
    Inter: require('./assets/fonts/Inter.ttf'),
    JetBrainsMono: require('./assets/fonts/JetBrainsMono.ttf'),
    NotoSansDevanagari: require('./assets/fonts/NotoSansDevanagari.ttf'),
  });
  const systemScheme = useColorScheme();
  const [themePref, setThemePref] = useState<ThemePreference>('signal');
  const [hapticPrefs, setHapticPrefs] = useState<HapticPreferences>(DEFAULT_HAPTIC_PREFERENCES);
  const [data, setData] = useState<MobileAppData>(DEFAULT_MOBILE_DATA);
  const dataRef = useRef<MobileAppData>(DEFAULT_MOBILE_DATA);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(PRESET_API_URLS.shared);
  const [syncing, setSyncing] = useState(false);
  const queueSyncInFlight = useRef(false);
  const lastQueueSyncAt = useRef(0);
  const syncSeqRef = useRef(0);
  const [syncNotice, setSyncNotice] = useState<{ message: string; tone: 'success' | 'warning' | 'info' } | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [workspaceEmpty, setWorkspaceEmpty] = useState(false);
  const workspaceRequestId = useRef(0);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userRole, setUserRole] = useState<'owner' | 'manager' | 'staff'>('staff');
  const navRef = useNavigationContainerRef<RootTabParamList>();
  const liveChannel = useMobileLiveChannel(apiBaseUrl);

  const palette = resolvePalette(themePref, systemScheme);

  const refreshLiveWorkspace = useCallback(async () => {
    if (!authUser) return;
    const requestId = ++workspaceRequestId.current;
    setWorkspaceLoading(true);
    setWorkspaceReady(false);
    setWorkspaceEmpty(false);
    setWorkspaceError('');
    dataRef.current = DEFAULT_MOBILE_DATA;
    setData(DEFAULT_MOBILE_DATA);
    const result = await loadLiveMobileWorkspace(apiBaseUrl);
    if (requestId !== workspaceRequestId.current) return;
    if (result.ok && result.data) {
      dataRef.current = result.data;
      setData(result.data);
      setWorkspaceReady(true);
      setWorkspaceEmpty(Boolean(result.empty));
      setWorkspaceError('');
      setSyncNotice({ message: result.message, tone: 'success' });
    } else {
      setWorkspaceReady(false);
      setWorkspaceError(result.message);
      setSyncNotice(null);
    }
    if (requestId === workspaceRequestId.current) setWorkspaceLoading(false);
  }, [apiBaseUrl, authUser]);

  useEffect(() => {
    if (authUser) {
      void refreshLiveWorkspace();
      return;
    }
    workspaceRequestId.current += 1;
    setWorkspaceLoading(false);
    setWorkspaceReady(false);
    setWorkspaceEmpty(false);
    setWorkspaceError('');
    dataRef.current = DEFAULT_MOBILE_DATA;
    setData(DEFAULT_MOBILE_DATA);
  }, [authUser, refreshLiveWorkspace]);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    void loadApiBaseUrl().then(setApiBaseUrl);
    void loadThemePreference().then(setThemePref);
    void loadHapticPreferences().then(setHapticPrefs);
    const unsub = subscribeAuthState((user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authUser) {
      setUserRole('staff');
      return;
    }
    void authorizedFetch(`${apiBaseUrl}/api/business-os/status`)
      .then((res) => (res.ok ? (res.json() as Promise<{ role?: string }>) : null))
      .then((json) => {
        if (json?.role === 'owner' || json?.role === 'manager' || json?.role === 'staff') {
          setUserRole(json.role);
        }
      })
      .catch(() => {
        /* stay least-privilege until connected */
      });
  }, [authUser, apiBaseUrl]);

  const handleChangeTheme = useCallback((pref: ThemePreference) => {
    setThemePref(pref);
    void saveThemePreference(pref);
  }, []);

  const handleChangeHapticPrefs = useCallback((next: HapticPreferences) => {
    setHapticPrefs(next);
    void saveHapticPreferences(next);
  }, []);

  const persistAndSync = useCallback(
    async (updater: (prev: MobileAppData) => MobileAppData) => {
      const seq = (syncSeqRef.current += 1);
      const next = updater(dataRef.current);
      dataRef.current = next;
      setData(next);
      const syncBody = {
        actor: next.operatorName,
        tasks: next.tasks.map((t) => ({
          externalId: t.id,
          title: t.title,
          category: t.category,
          completed: t.completed,
        })),
        deals: next.deals.map((d) => ({
          externalId: d.id,
          companyName: d.companyName,
          title: d.title,
          stage: d.stage,
          valueInr: d.valueInr,
          probability: d.probability,
          momentum: d.momentum,
          nextStep: d.nextStep,
        })),
      };
      try {
        const res = await authorizedFetch(`${apiBaseUrl}/api/business-os/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(syncBody),
        });
        if (!res.ok) throw new Error('Sync unavailable');
        // Ignore stale response if a newer edit is already in flight
        if (seq !== syncSeqRef.current) return;
        const synced = { ...dataRef.current, lastSyncedAt: new Date().toISOString() };
        dataRef.current = synced;
        setData(synced);
      } catch {
        const qRes = await enqueueOfflineSyncMobile(syncBody);
        if (!qRes.ok) {
          setSyncNotice({
            message: `Offline queue could not save (low storage?): ${qRes.error ?? 'write failed'}`,
            tone: 'warning',
          });
          return;
        }
        const queued = { ...dataRef.current, queuedSyncCount: qRes.count };
        dataRef.current = queued;
        setData(queued);
      }
    },
    [apiBaseUrl],
  );

  const syncQueue = useCallback(async (quiet: boolean) => {
    if (queueSyncInFlight.current || !authUser || !workspaceReady) return;
    queueSyncInFlight.current = true;
    lastQueueSyncAt.current = Date.now();
    setSyncing(true);
    try {
      const res = await flushOfflineSyncMobile(apiBaseUrl);
      const updated: MobileAppData = {
        ...dataRef.current,
        queuedSyncCount: res.remaining,
        lastSyncedAt: res.ok ? new Date().toISOString() : dataRef.current.lastSyncedAt,
      };
      dataRef.current = updated;
      setData(updated);
      if (!quiet) setSyncNotice({
        message: res.message,
        tone: res.ok ? 'success' : 'warning',
      });
      if (!quiet && res.ok) {
        triggerNotificationHaptic('success');
      } else if (!quiet) {
        triggerNotificationHaptic('warning');
      }
    } finally {
      queueSyncInFlight.current = false;
      setSyncing(false);
    }
  }, [apiBaseUrl, authUser, workspaceReady]);
  const handleSyncNow = useCallback(() => syncQueue(false), [syncQueue]);

  // Foreground AppState auto-sync (Expo Go–compatible alternative to background fetch)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && (dataRef.current.queuedSyncCount > 0 || Date.now() - lastQueueSyncAt.current > 60_000)) {
        void syncQueue(true);
      }
    });
    return () => sub.remove();
  }, [syncQueue]);

  const handleToggleTask = useCallback(
    (taskId: string) => {
      void persistAndSync((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)),
      }));
    },
    [persistAndSync],
  );

  const handleAddTask = useCallback(
    (title: string) => {
      const nextTask = {
        id: `task-${Date.now()}`,
        title,
        category: 'followup',
        dueHint: 'Today',
        completed: false,
      };
      void persistAndSync((prev) => ({ ...prev, tasks: [nextTask, ...prev.tasks] }));
    },
    [persistAndSync],
  );

  const handleDeleteTask = useCallback(
    (taskId: string) => {
      void persistAndSync((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }));
    },
    [persistAndSync],
  );

  const handleAdvanceDeal = useCallback(
    (dealId: string) => {
      void persistAndSync((prev) => ({
        ...prev,
        deals: prev.deals.map((d) => {
          if (d.id !== dealId) return d;
          const { stage, probabilityBump } = computeNextStage(d.stage);
          const nextProb = stage === 'won' ? 100 : Math.min(95, d.probability + probabilityBump);
          const updated: MobileDeal = {
            ...d,
            stage,
            probability: nextProb,
            momentum: 'accelerating',
          };
          if (stage === 'won' || d.stage === 'lost') {
            delete updated.riskFlag;
          }
          return updated;
        }),
      }));
    },
    [persistAndSync],
  );

  const handleMarkLost = useCallback(
    (dealId: string) => {
      void persistAndSync((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId ? { ...d, stage: 'lost' as const, probability: 0, momentum: 'at_risk' as const } : d,
        ),
      }));
    },
    [persistAndSync],
  );

  const handleAddDeal = useCallback(
    (deal: Omit<MobileDeal, 'id'>) => {
      const nextDeal: MobileDeal = { ...deal, id: `deal-${Date.now()}` };
      void persistAndSync((prev) => ({ ...prev, deals: [nextDeal, ...prev.deals] }));
    },
    [persistAndSync],
  );

  const handleApproveMeetingActions = useCallback(
    (
      actions: Array<{ title: string; category: string; dueHint: string }>,
      extraction: MobileMeetingExtraction,
    ) => {
      const newTasks = actions.map((a, idx) => ({
        id: `mtg-${Date.now()}-${idx}`,
        title: a.title,
        category: a.category,
        dueHint: a.dueHint,
        completed: false,
      }));
      void persistAndSync((prev) => ({
        ...prev,
        tasks: [...newTasks, ...prev.tasks],
        meetingHistory: [extraction, ...prev.meetingHistory].slice(0, 12),
      }));
    },
    [persistAndSync],
  );

  const handleResetDemoData = useCallback(async () => {
    await clearCachedMobileData();
    dataRef.current = DEFAULT_MOBILE_DATA;
    setData(DEFAULT_MOBILE_DATA);
    setWorkspaceReady(false);
    setWorkspaceEmpty(false);
    setSyncNotice(null);
    await refreshLiveWorkspace();
  }, [refreshLiveWorkspace]);

  const handleSetPin = useCallback((pin: string | null) => {
    void saveStoredPin(pin);
  }, []);

  const handleSignOut = useCallback(() => {
    void signOutUser().then(() => {
      setSyncNotice({ message: `Signed out (${userRole}).`, tone: 'info' });
    });
  }, [userRole]);

  const openTaskCount = data.tasks.filter((t) => !t.completed).length;

  const navTheme =
    palette.mode === 'dark'
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            background: palette.bg,
            card: palette.tabBarBg,
            text: palette.textPrimary,
            border: palette.border,
            primary: palette.cyan,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            background: palette.bg,
            card: palette.tabBarBg,
            text: palette.textPrimary,
            border: palette.border,
            primary: palette.cyan,
          },
        };

  if (!fontsLoaded) {
    return (
      <View style={[styles.errorShell, { backgroundColor: palette.bg }]}>
        <ActivityIndicator color={palette.cyan} />
        <Text style={[styles.errorBody, { color: palette.textMuted, marginTop: 12 }]}>
          Loading ṚTA by KARM…
        </Text>
      </View>
    );
  }

  return (
    <MobileErrorBoundary>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <StatusBar style={palette.statusBarStyle} />
        {!authReady ? (
          <View style={[styles.errorShell, { backgroundColor: palette.bg }]}>
            <Text style={[styles.errorBody, { color: palette.textMuted }]}>Checking secure session…</Text>
          </View>
        ) : !authUser ? (
          <AuthSignInScreen palette={palette} />
        ) : (
          <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: palette.bg }}>
            {workspaceLoading || (!workspaceReady && !workspaceError) ? (
              <View style={[styles.workspaceState, { backgroundColor: palette.bg }]}>
                <ActivityIndicator size="large" color={palette.cyan} />
                <Text style={[styles.errorBody, { color: palette.textMuted, marginTop: 14 }]}>Loading live Karm Enterprises workspace…</Text>
              </View>
            ) : workspaceError ? (
              <View style={[styles.workspaceState, { backgroundColor: palette.bg }]}>
                <KarmIcon name="cloudOffline" size={38} color={palette.rose} />
                <Text style={[styles.errorHeading, { color: palette.textPrimary, marginTop: 14 }]}>Live workspace unavailable</Text>
                <Text style={[styles.errorBody, { color: palette.textMuted }]}>{workspaceError}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => void refreshLiveWorkspace()}
                  style={[styles.workspaceButton, { backgroundColor: palette.cyan }]}
                >
                  <Text style={[styles.workspaceButtonText, { color: palette.onAccent }]}>Try again</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" onPress={handleSignOut} style={styles.workspaceSecondaryButton}>
                  <Text style={[styles.workspaceSecondaryText, { color: palette.textMuted }]}>Sign out</Text>
                </TouchableOpacity>
              </View>
            ) : workspaceEmpty ? (
              <View style={[styles.workspaceState, { backgroundColor: palette.bg }]}>
                <KarmIcon name="files" size={38} color={palette.cyan} />
                <Text style={[styles.errorHeading, { color: palette.textPrimary, marginTop: 14 }]}>Karm Enterprises workspace is empty</Text>
                <Text style={[styles.errorBody, { color: palette.textMuted }]}>Connected to live server. No saved business records were found, so no demo figures are shown.</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => void refreshLiveWorkspace()}
                  style={[styles.workspaceButton, { backgroundColor: palette.cyan }]}
                >
                  <Text style={[styles.workspaceButtonText, { color: palette.onAccent }]}>Refresh workspace</Text>
                </TouchableOpacity>
              </View>
            ) : (
            <>
            <MobileLiveHeader
              palette={palette}
              live={liveChannel}
              alertCount={openTaskCount}
              queuedCount={data.queuedSyncCount}
              pinEnabled={true}
              onReconnect={() => {
                liveChannel.reconnectNow();
                void handleSyncNow();
              }}
              onRefreshScan={liveChannel.refreshScanSummary}
              onOpenFlux={() => {
                if (navRef.isReady()) navRef.navigate('FluxAI');
              }}
              onOpenAlerts={() => {
                if (navRef.isReady()) navRef.navigate('BIHome');
              }}
              onLockNow={handleSignOut}
            />
            <NavigationContainer ref={navRef} theme={navTheme}>
            <Tab.Navigator
              screenOptions={({ route }) => ({
                headerShown: false,
                tabBarActiveTintColor: palette.cyan,
                tabBarInactiveTintColor: palette.textMuted,
                tabBarBadgeStyle: {
                  backgroundColor: route.name === 'More' ? palette.amber : palette.violet,
                  color: palette.onAccent,
                  fontSize: 10,
                  fontWeight: '700',
                },
                tabBarStyle: {
                  backgroundColor: palette.tabBarBg,
                  borderTopColor: palette.border,
                  borderTopWidth: 1,
                  paddingTop: 8,
                },
                tabBarLabelStyle: {
                  fontFamily: MOBILE_TYPOGRAPHY.navLabel.fontFamily,
                  fontSize: MOBILE_TYPOGRAPHY.navLabel.fontSize,
                  fontWeight: MOBILE_TYPOGRAPHY.navLabel.fontWeight,
                  letterSpacing: MOBILE_TYPOGRAPHY.navLabel.letterSpacing,
                  lineHeight: MOBILE_TYPOGRAPHY.navLabel.lineHeight,
                },
                tabBarIcon: ({ color, size, focused }) => {
                  const iconMap: Record<keyof RootTabParamList, KarmIconName> = {
                    BIHome: 'analytics',
                    FluxAI: 'flux',
                    Pipeline: 'projects',
                    Meetings: 'documents',
                    More: 'settings',
                  };
                  return <KarmIcon name={iconMap[route.name]} size={size} color={color} state={focused ? 'selected' : 'default'} />;
                },
              })}
              screenListeners={{
                tabPress: () => {
                  triggerSelectionHaptic();
                },
              }}
            >
              <Tab.Screen
                name="BIHome"
                options={{
                  tabBarLabel: 'Today',
                  tabBarAccessibilityLabel: 'Today Command Deck',
                  ...(openTaskCount > 0 ? { tabBarBadge: openTaskCount } : {}),
                }}
              >
                {({ navigation }) => (
                  <BiHomeScreen
                    data={data}
                    palette={palette}
                    syncing={syncing}
                    syncNotice={syncNotice}
                    onDismissNotice={() => setSyncNotice(null)}
                    onSyncNow={() => void handleSyncNow()}
                    onToggleTask={handleToggleTask}
                    onAddTask={handleAddTask}
                    onDeleteTask={handleDeleteTask}
                    onJumpToTab={(tab, params) => {
                      if (tab === 'Pipeline') navigation.navigate('Pipeline', params);
                      else navigation.navigate(tab);
                    }}
                  />
                )}
              </Tab.Screen>
              <Tab.Screen
                name="FluxAI"
                options={{ tabBarLabel: 'Flux AI', tabBarAccessibilityLabel: 'Flux AI Command Hub' }}
              >
                {() => <FluxAiScreen data={data} apiBaseUrl={apiBaseUrl} palette={palette} />}
              </Tab.Screen>
              <Tab.Screen
                name="Pipeline"
                options={{ tabBarLabel: 'Pipeline', tabBarAccessibilityLabel: 'Deals and Money Pipeline' }}
              >
                {({ route }) => (
                  <PipelineScreen
                    data={data}
                    apiBaseUrl={apiBaseUrl}
                    palette={palette}
                    syncing={syncing}
                    requestedView={route.params?.initialView}
                    onSyncNow={() => void handleSyncNow()}
                    onAdvanceDeal={handleAdvanceDeal}
                    onMarkLost={handleMarkLost}
                    onAddDeal={handleAddDeal}
                  />
                )}
              </Tab.Screen>
              <Tab.Screen
                name="Meetings"
                options={{ tabBarLabel: 'Meetings', tabBarAccessibilityLabel: 'Meetings Action Extractor' }}
              >
                {() => (
                  <MeetingsScreen
                    data={data}
                    apiBaseUrl={apiBaseUrl}
                    palette={palette}
                    onApproveActions={handleApproveMeetingActions}
                  />
                )}
              </Tab.Screen>
              <Tab.Screen
                name="More"
                options={{
                  tabBarLabel: 'More',
                  tabBarAccessibilityLabel: 'Settings and Diagnostics',
                  ...(data.queuedSyncCount > 0 ? { tabBarBadge: data.queuedSyncCount } : {}),
                }}
              >
                {() => (
                  <MoreSettingsScreen
                    data={data}
                    apiBaseUrl={apiBaseUrl}
                    themePref={themePref}
                    hapticPrefs={hapticPrefs}
                    palette={palette}
                    syncing={syncing}
                    syncNotice={syncNotice}
                    onDismissNotice={() => setSyncNotice(null)}
                    pinEnabled={true}
                    onChangeTheme={handleChangeTheme}
                    onChangeHapticPrefs={handleChangeHapticPrefs}
                    onSaveApiUrl={(u) => {
                      void saveApiBaseUrl(u).then(setApiBaseUrl);
                    }}
                    onFlushQueue={() => void handleSyncNow()}
                    onResetDemoData={() => void handleResetDemoData()}
                    onSetPin={handleSetPin}
                    onLockNow={handleSignOut}
                    liveReady={workspaceReady && !workspaceError && !workspaceEmpty}
                  />
                )}
              </Tab.Screen>
            </Tab.Navigator>
            </NavigationContainer>
            </>
            )}
          </SafeAreaView>
        )}
      </SafeAreaProvider>
    </MobileErrorBoundary>
  );
}

const styles = StyleSheet.create({
  errorShell: {
    flex: 1,
    backgroundColor: SIGNAL_PALETTE.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorHeading: { ...MOBILE_TYPOGRAPHY.sectionTitle, color: SIGNAL_PALETTE.textPrimary, marginBottom: 8 },
  errorBody: { ...MOBILE_TYPOGRAPHY.supporting, color: SIGNAL_PALETTE.textMuted, textAlign: 'center' },
  workspaceState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 32 },
  workspaceButton: { minHeight: 46, minWidth: 150, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 20, marginTop: 22 },
  workspaceButtonText: { fontSize: 15, fontWeight: '700' },
  workspaceSecondaryButton: { padding: 14, marginTop: 4 },
  workspaceSecondaryText: { fontSize: 14, fontWeight: '600' },
});
