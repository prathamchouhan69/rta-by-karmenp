import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { DARK_PALETTE, LIGHT_PALETTE, MOBILE_TYPOGRAPHY, type ThemePreference } from './src/theme';
import {
  DEFAULT_MOBILE_DATA,
  enqueueOfflineSyncMobile,
  flushOfflineSyncMobile,
  loadApiBaseUrl,
  loadCachedMobileData,
  saveApiBaseUrl,
  saveCachedMobileData,
  type MobileAppData,
  type MobileDealStage,
} from './src/data/mobileStore';
import { BiHomeScreen } from './src/screens/BiHomeScreen';
import { FluxAiScreen } from './src/screens/FluxAiScreen';
import { PipelineScreen } from './src/screens/PipelineScreen';
import { MeetingsScreen } from './src/screens/MeetingsScreen';
import { MoreSettingsScreen } from './src/screens/MoreSettingsScreen';

type RootTabParamList = {
  BIHome: undefined;
  FluxAI: undefined;
  Pipeline: undefined;
  Meetings: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();
const STAGE_FLOW: MobileDealStage[] = ['discovery', 'qualified', 'proposal', 'negotiation', 'won'];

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
  const [themePref, setThemePref] = useState<ThemePreference>('system');
  const [data, setData] = useState<MobileAppData>(DEFAULT_MOBILE_DATA);
  const [apiBaseUrl, setApiBaseUrl] = useState('http://localhost:3000');
  const [syncing, setSyncing] = useState(false);

  const effectiveDark = themePref === 'dark' || (themePref === 'system' && systemScheme !== 'light');
  const palette = effectiveDark ? DARK_PALETTE : LIGHT_PALETTE;

  useEffect(() => {
    void loadCachedMobileData().then(setData);
    void loadApiBaseUrl().then(setApiBaseUrl);
  }, []);

  const persistAndSync = useCallback(
    async (next: MobileAppData) => {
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
        const synced = { ...next, lastSyncedAt: new Date().toISOString() };
        setData(synced);
        await saveCachedMobileData(synced);
      } catch {
        const queuedCount = await enqueueOfflineSyncMobile(syncBody);
        const queued = { ...next, queuedSyncCount: queuedCount };
        setData(queued);
        await saveCachedMobileData(queued);
      }
    },
    [apiBaseUrl],
  );

  const handleSyncNow = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await flushOfflineSyncMobile(apiBaseUrl);
      const updated: MobileAppData = {
        ...data,
        queuedSyncCount: res.remaining,
        lastSyncedAt: new Date().toISOString(),
      };
      setData(updated);
      await saveCachedMobileData(updated);
    } finally {
      setSyncing(false);
    }
  }, [apiBaseUrl, data]);

  // Foreground AppState auto-sync (Expo Go–compatible alternative to background fetch)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void flushOfflineSyncMobile(apiBaseUrl).then((res) => {
          setData((prev) => ({ ...prev, queuedSyncCount: res.remaining }));
        });
      }
    });
    return () => sub.remove();
  }, [apiBaseUrl]);

  const handleAdvanceDeal = useCallback(
    (dealId: string) => {
      const nextDeals = data.deals.map((d) => {
        if (d.id !== dealId) return d;
        const idx = STAGE_FLOW.indexOf(d.stage);
        const nextStage = idx >= 0 && idx < STAGE_FLOW.length - 1 ? STAGE_FLOW[idx + 1] : 'won';
        const nextProb = nextStage === 'won' ? 100 : Math.min(95, d.probability + 20);
        return { ...d, stage: nextStage, probability: nextProb, momentum: 'accelerating' as const };
      });
      void persistAndSync({ ...data, deals: nextDeals });
    },
    [data, persistAndSync],
  );

  const handleApproveMeetingActions = useCallback(
    (actions: Array<{ title: string; category: string; dueHint: string }>) => {
      const newTasks = actions.map((a, idx) => ({
        id: `mtg-${Date.now()}-${idx}`,
        title: a.title,
        category: a.category,
        dueHint: a.dueHint,
        completed: false,
      }));
      void persistAndSync({ ...data, tasks: [...newTasks, ...data.tasks] });
    },
    [data, persistAndSync],
  );

  const navTheme = effectiveDark
    ? { ...DarkTheme, colors: { ...DarkTheme.colors, background: palette.bg, card: palette.tabBarBg, text: palette.textPrimary, border: palette.border, primary: palette.cyan } }
    : { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: palette.bg, card: palette.tabBarBg, text: palette.textPrimary, border: palette.border, primary: palette.cyan } };

  return (
    <MobileErrorBoundary>
      <SafeAreaProvider>
        <StatusBar style={effectiveDark ? 'light' : 'dark'} />
        <NavigationContainer theme={navTheme}>
          <Tab.Navigator
            screenOptions={({ route }) => ({
              headerShown: false,
              tabBarActiveTintColor: palette.cyan,
              tabBarInactiveTintColor: palette.textMuted,
              tabBarStyle: {
                backgroundColor: palette.tabBarBg,
                borderTopColor: palette.border,
                borderTopWidth: 1,
                height: 82,
                paddingTop: 8,
                paddingBottom: 24,
              },
              tabBarLabelStyle: {
                ...MOBILE_TYPOGRAPHY.navLabel,
              },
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
            <Tab.Screen name="BIHome" options={{ tabBarLabel: 'BI Home' }}>
              {({ navigation }) => (
                <BiHomeScreen
                  data={data}
                  palette={palette}
                  syncing={syncing}
                  onSyncNow={() => void handleSyncNow()}
                  onJumpToTab={(tab) => navigation.navigate(tab)}
                />
              )}
            </Tab.Screen>
            <Tab.Screen name="FluxAI" options={{ tabBarLabel: 'Flux AI' }}>
              {() => <FluxAiScreen data={data} apiBaseUrl={apiBaseUrl} palette={palette} />}
            </Tab.Screen>
            <Tab.Screen name="Pipeline" options={{ tabBarLabel: 'Pipeline' }}>
              {() => <PipelineScreen data={data} palette={palette} onAdvanceDeal={handleAdvanceDeal} />}
            </Tab.Screen>
            <Tab.Screen name="Meetings" options={{ tabBarLabel: 'Meetings' }}>
              {() => (
                <MeetingsScreen
                  data={data}
                  apiBaseUrl={apiBaseUrl}
                  palette={palette}
                  onApproveActions={handleApproveMeetingActions}
                />
              )}
            </Tab.Screen>
            <Tab.Screen name="More" options={{ tabBarLabel: 'More' }}>
              {() => (
                <MoreSettingsScreen
                  data={data}
                  apiBaseUrl={apiBaseUrl}
                  themePref={themePref}
                  palette={palette}
                  onChangeTheme={setThemePref}
                  onSaveApiUrl={(u) => {
                    setApiBaseUrl(u);
                    void saveApiBaseUrl(u);
                  }}
                  onFlushQueue={() => void handleSyncNow()}
                />
              )}
            </Tab.Screen>
          </Tab.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </MobileErrorBoundary>
  );
}

const styles = StyleSheet.create({
  errorShell: { flex: 1, backgroundColor: '#070A10', alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorHeading: { ...MOBILE_TYPOGRAPHY.sectionTitle, color: '#F8FAFC', marginBottom: 8 },
  errorBody: { ...MOBILE_TYPOGRAPHY.supporting, color: '#94A3B8', textAlign: 'center' },
});
