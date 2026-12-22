import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { DarkTheme, DefaultTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MOBILE_TYPOGRAPHY,
  resolvePalette,
  SIGNAL_PALETTE,
  type ThemePreference,
} from './src/theme';
import { computeNextStage } from './src/lib/mobileLogic';
import {
  clearOfflineQueueMobile,
  DEFAULT_MOBILE_DATA,
  enqueueOfflineSyncMobile,
  flushOfflineSyncMobile,
  loadApiBaseUrl,
  loadCachedMobileData,
  loadStoredPinHash,
  loadThemePreference,
  PRESET_API_URLS,
  saveApiBaseUrl,
  saveCachedMobileData,
  saveStoredPin,
  saveThemePreference,
  type MobileAppData,
  type MobileDeal,
  type MobileMeetingExtraction,
} from './src/data/mobileStore';
import { PinLockScreen } from './src/components/PinLockScreen';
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
  const systemScheme = useColorScheme();
  const [themePref, setThemePref] = useState<ThemePreference>('signal');
  const [data, setData] = useState<MobileAppData>(DEFAULT_MOBILE_DATA);
  const dataRef = useRef<MobileAppData>(DEFAULT_MOBILE_DATA);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(PRESET_API_URLS.shared);
  const [syncing, setSyncing] = useState(false);
  const queueSyncInFlight = useRef(false);
  const lastQueueSyncAt = useRef(0);
  const [syncNotice, setSyncNotice] = useState<{ message: string; tone: 'success' | 'warning' | 'info' } | null>(null);
  const [pinHash, setPinHash] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const navRef = useNavigationContainerRef<RootTabParamList>();
  const liveChannel = useMobileLiveChannel(apiBaseUrl);

  const palette = resolvePalette(themePref, systemScheme);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    void loadCachedMobileData().then((loaded) => {
      dataRef.current = loaded;
      setData(loaded);
    });
    void loadApiBaseUrl().then(setApiBaseUrl);
    void loadThemePreference().then(setThemePref);
    void loadStoredPinHash().then((h) => {
      if (h) {
        setPinHash(h);
        setLocked(true);
      }
    });
  }, []);

  const handleChangeTheme = useCallback((pref: ThemePreference) => {
    setThemePref(pref);
    void saveThemePreference(pref);
  }, []);

  const persistAndSync = useCallback(
    async (updater: (prev: MobileAppData) => MobileAppData) => {
      const next = updater(dataRef.current);
      dataRef.current = next;
      setData(next);
      await saveCachedMobileData(next);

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
        const res = await fetch(`${apiBaseUrl}/api/business-os/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(syncBody),
        });
        if (!res.ok) throw new Error('Sync unavailable');
        const synced = { ...dataRef.current, lastSyncedAt: new Date().toISOString() };
        dataRef.current = synced;
        setData(synced);
        await saveCachedMobileData(synced);
      } catch {
        const queuedCount = await enqueueOfflineSyncMobile(syncBody);
        const queued = { ...dataRef.current, queuedSyncCount: queuedCount };
        dataRef.current = queued;
        setData(queued);
        await saveCachedMobileData(queued);
      }
    },
    [apiBaseUrl],
  );

  const syncQueue = useCallback(async (quiet: boolean) => {
    if (queueSyncInFlight.current || locked) return;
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
      await saveCachedMobileData(updated);
      if (!quiet) setSyncNotice({
        message: res.message,
        tone: res.ok ? 'success' : 'warning',
      });
      if (!quiet && res.ok) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (!quiet) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    } finally {
      queueSyncInFlight.current = false;
      setSyncing(false);
    }
  }, [apiBaseUrl, locked]);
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
    await clearOfflineQueueMobile();
    const fresh = { ...DEFAULT_MOBILE_DATA, queuedSyncCount: 0, lastSyncedAt: null };
    dataRef.current = fresh;
    setData(fresh);
    await saveCachedMobileData(fresh);
    setSyncNotice({ message: 'Sample data restored and offline queue cleared.', tone: 'info' });
  }, []);

  const handleSetPin = useCallback((pin: string | null) => {
    void saveStoredPin(pin).then((hashed) => {
      setPinHash(hashed);
      if (!hashed) setLocked(false);
    });
  }, []);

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

  return (
    <MobileErrorBoundary>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <StatusBar style={palette.statusBarStyle} />
        {locked && pinHash ? (
          <PinLockScreen expectedHash={pinHash} palette={palette} onUnlock={() => setLocked(false)} />
        ) : (
          <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: palette.bg }}>
            <MobileLiveHeader
              palette={palette}
              live={liveChannel}
              alertCount={openTaskCount}
              queuedCount={data.queuedSyncCount}
              pinEnabled={Boolean(pinHash)}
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
              onLockNow={() => setLocked(true)}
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
                tabBarLabelStyle: { ...MOBILE_TYPOGRAPHY.navLabel },
                tabBarIcon: ({ color, size, focused }) => {
                  const iconMap: Record<keyof RootTabParamList, keyof typeof Ionicons.glyphMap> = {
                    BIHome: focused ? 'analytics' : 'analytics-outline',
                    FluxAI: focused ? 'sparkles' : 'sparkles-outline',
                    Pipeline: focused ? 'briefcase' : 'briefcase-outline',
                    Meetings: focused ? 'document-text' : 'document-text-outline',
                    More: focused ? 'options' : 'options-outline',
                  };
                  return <Ionicons name={iconMap[route.name]} size={size} color={color} />;
                },
              })}
              screenListeners={{
                tabPress: () => {
                  void Haptics.selectionAsync();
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
                    palette={palette}
                    syncing={syncing}
                    syncNotice={syncNotice}
                    onDismissNotice={() => setSyncNotice(null)}
                    pinEnabled={Boolean(pinHash)}
                    onChangeTheme={handleChangeTheme}
                    onSaveApiUrl={(u) => {
                      void saveApiBaseUrl(u).then(setApiBaseUrl);
                    }}
                    onFlushQueue={() => void handleSyncNow()}
                    onResetDemoData={() => void handleResetDemoData()}
                    onSetPin={handleSetPin}
                    onLockNow={() => setLocked(true)}
                  />
                )}
              </Tab.Screen>
            </Tab.Navigator>
            </NavigationContainer>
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
});
