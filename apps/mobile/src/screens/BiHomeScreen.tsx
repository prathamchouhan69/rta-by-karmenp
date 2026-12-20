import React, { useMemo, useRef, useState } from 'react';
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
import { formatInrCompactMobile, MOBILE_TYPOGRAPHY, type AppPalette } from '../theme';
import { computePipelineBi } from '../lib/mobileLogic';
import type { MobileAppData } from '../data/mobileStore';
import { NativeForecastChart, NativeFunnelBars, NativeGoalRing } from '../components/BiCharts';
import {
  Card,
  FeedbackBanner,
  OfflineSyncStrip,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  SegmentBar,
} from '../components/SharedUi';

export interface BiHomeScreenProps {
  data: MobileAppData;
  palette: AppPalette;
  syncing: boolean;
  syncNotice: { message: string; tone: 'success' | 'warning' | 'info' } | null;
  onDismissNotice: () => void;
  onSyncNow: () => void;
  onToggleTask: (taskId: string) => void;
  onAddTask: (title: string) => void;
  onDeleteTask: (taskId: string) => void;
  onJumpToTab: (
    tab: 'FluxAI' | 'Pipeline' | 'Meetings' | 'More',
    params?: { initialView?: 'deals' | 'money' },
  ) => void;
}

export const BiHomeScreen: React.FC<BiHomeScreenProps> = ({
  data,
  palette,
  syncing,
  syncNotice,
  onDismissNotice,
  onSyncNow,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  onJumpToTab,
}) => {
  const insets = useSafeAreaInsets();
  const taskInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [scenario, setScenario] = useState<'conservative' | 'base' | 'upside'>('base');
  const [taskDraft, setTaskDraft] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);

  const computed = useMemo(() => {
    const completedTasks = data.tasks.filter((t) => t.completed).length;
    const bi = computePipelineBi(
      data.deals,
      data.monthlyActualInr,
      data.monthlyTargetInr,
      completedTasks,
      data.tasks.length,
    );
    const stalled = data.deals.filter(
      (d) =>
        d.stage !== 'won' &&
        d.stage !== 'lost' &&
        (d.momentum === 'stalling' || d.momentum === 'at_risk' || Boolean(d.riskFlag)),
    );
    return { ...bi, stalled, completedTasks };
  }, [data]);

  const handleQuickAdd = () => {
    const clean = taskDraft.trim();
    if (clean.length < 3) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setTaskError('Enter at least 3 characters to add a task.');
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onAddTask(clean);
    setTaskDraft('');
    setTaskError(null);
  };

  const confirmDeleteTask = (taskId: string, title: string) => {
    Alert.alert('Delete Task?', `Remove "${title}" from Today’s Plan?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onDeleteTask(taskId);
        },
      },
    ]);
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
          paddingBottom: 32,
          paddingHorizontal: 16,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        refreshControl={<RefreshControl refreshing={syncing} onRefresh={onSyncNow} tintColor={palette.cyan} />}
      >
        <ScreenHeader
          eyebrow="Ṛta by KARM · Command Deck"
          titlePrefix="Good day,"
          titleAccent={data.operatorName}
          subtitle={`${data.businessName} · ${palette.label} theme`}
          palette={palette}
          right={
            <TouchableOpacity
              activeOpacity={0.72}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onSyncNow();
              }}
              disabled={syncing}
              accessibilityRole="button"
              accessibilityLabel={syncing ? 'Syncing workspace data' : 'Sync workspace data'}
              accessibilityState={{ busy: syncing, disabled: syncing }}
              style={[styles.syncBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={palette.cyan} />
              ) : (
                <Ionicons name="sync-outline" size={20} color={palette.cyan} />
              )}
              {data.queuedSyncCount > 0 ? (
                <View style={[styles.badgeDot, { backgroundColor: palette.amber }]} />
              ) : null}
            </TouchableOpacity>
          }
        />

        <FeedbackBanner
          message={syncNotice?.message ?? null}
          tone={syncNotice?.tone ?? 'info'}
          palette={palette}
          onDismiss={onDismissNotice}
        />

        <OfflineSyncStrip queuedCount={data.queuedSyncCount} palette={palette} onFlush={onSyncNow} />

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            activeOpacity={0.76}
            onPress={() => {
              void Haptics.selectionAsync();
              onJumpToTab('More');
            }}
            accessibilityRole="button"
            accessibilityLabel="Check Zoho Books connection and secrets"
            style={{
              flex: 1,
              minHeight: 44,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: palette.border,
              backgroundColor: palette.surface,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="key-outline" size={16} color={palette.cyan} />
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: palette.textPrimary }}>Zoho Status</Text>
            </View>
            <Ionicons name="chevron-forward" size={14} color={palette.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.76}
            onPress={() => {
              void Haptics.selectionAsync();
              onJumpToTab('FluxAI');
            }}
            accessibilityRole="button"
            accessibilityLabel="Open Flux AI daily copilot"
            style={{
              flex: 1,
              minHeight: 44,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: palette.border,
              backgroundColor: palette.surface,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="sparkles-outline" size={16} color={palette.violet} />
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: palette.textPrimary }}>Flux Copilot</Text>
            </View>
            <Ionicons name="chevron-forward" size={14} color={palette.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.kpiGrid}>
          <TouchableOpacity
            activeOpacity={0.76}
            onPress={() => {
              void Haptics.selectionAsync();
              onJumpToTab('Pipeline', { initialView: 'deals' });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Weighted pipeline ${formatInrCompactMobile(computed.weighted)}. Tap to view deals.`}
            style={{ flex: 1 }}
          >
            <Card palette={palette} style={styles.kpiCard}>
              <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Weighted pipeline</Text>
              <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
                {formatInrCompactMobile(computed.weighted)}
              </Text>
              <Text style={[styles.kpiSub, { color: palette.textMuted }]}>
                of {formatInrCompactMobile(computed.totalOpen)} open
              </Text>
            </Card>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.76}
            onPress={() => {
              void Haptics.selectionAsync();
              onJumpToTab('Pipeline', { initialView: 'money' });
            }}
            accessibilityRole="button"
            accessibilityLabel={`90-day ${scenario} forecast ${formatInrCompactMobile(computed.totals90d[scenario])}. Tap to view money aging.`}
            style={{ flex: 1 }}
          >
            <Card palette={palette} style={styles.kpiCard}>
              <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>90-day {scenario}</Text>
              <Text style={[styles.kpiValue, { color: palette.cyan }]}>
                {formatInrCompactMobile(computed.totals90d[scenario])}
              </Text>
              <Text style={[styles.kpiSub, { color: palette.textMuted }]}>
                Won {formatInrCompactMobile(computed.won)}
              </Text>
            </Card>
          </TouchableOpacity>
        </View>

        <Card palette={palette}>
          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>90-Day Revenue Forecast</Text>
          <Text style={[styles.cardSub, { color: palette.textMuted, marginBottom: 12 }]}>
            Switch scenario to compare trajectory
          </Text>
          <SegmentBar
            options={[
              { key: 'conservative', label: 'Conservative' },
              { key: 'base', label: 'Base' },
              { key: 'upside', label: 'Upside' },
            ]}
            value={scenario}
            onChange={setScenario}
            palette={palette}
            accent="violet"
          />
          <View style={{ marginTop: 14 }}>
            <NativeForecastChart data={computed.forecast} scenario={scenario} palette={palette} />
          </View>
        </Card>

        <View style={styles.ringRow}>
          <TouchableOpacity
            activeOpacity={0.76}
            onPress={() => {
              void Haptics.selectionAsync();
              onJumpToTab('Pipeline', { initialView: 'money' });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Monthly target ${computed.attainmentPct}% attained. Tap to open Money and Aging.`}
            style={{ flex: 1 }}
          >
            <NativeGoalRing
              pct={computed.attainmentPct}
              label="Monthly Target"
              sublabel={formatInrCompactMobile(data.monthlyActualInr)}
              color={palette.cyan}
              palette={palette}
            />
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.76}
            onPress={() => {
              void Haptics.selectionAsync();
              taskInputRef.current?.focus();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Today's plan ${computed.taskPct}% complete. Tap to add a task.`}
            style={{ flex: 1 }}
          >
            <NativeGoalRing
              pct={computed.taskPct}
              label="Today’s Plan"
              sublabel={`${computed.completedTasks}/${data.tasks.length} done`}
              color={palette.violet}
              palette={palette}
            />
          </TouchableOpacity>
        </View>

        {/* Interactive Today's Plan */}
        <Card palette={palette}>
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Today’s Plan</Text>
            <Text style={[styles.metaCount, { color: palette.textMuted }]}>
              {computed.completedTasks}/{data.tasks.length} complete
            </Text>
          </View>

          <View style={styles.addRow}>
            <TextInput
              ref={taskInputRef}
              value={taskDraft}
              onChangeText={(t) => {
                setTaskDraft(t);
                if (taskError) setTaskError(null);
              }}
              placeholder="Add an action for today…"
              placeholderTextColor={palette.textMuted}
              returnKeyType="done"
              onSubmitEditing={handleQuickAdd}
              accessibilityLabel="New task title"
              style={[
                styles.taskInput,
                {
                  backgroundColor: palette.inset,
                  borderColor: taskError ? palette.rose : palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />
            <TouchableOpacity
              activeOpacity={0.76}
              onPress={handleQuickAdd}
              accessibilityRole="button"
              accessibilityLabel="Add task to Today's Plan"
              style={[
                styles.addTaskBtn,
                {
                  backgroundColor: taskDraft.trim().length >= 3 ? palette.cyan : palette.raised,
                  borderColor: taskDraft.trim().length >= 3 ? palette.cyan : palette.borderStrong,
                },
              ]}
            >
              <Ionicons
                name="add"
                size={22}
                color={taskDraft.trim().length >= 3 ? palette.onAccent : palette.textSecondary}
              />
            </TouchableOpacity>
          </View>
          {taskError ? <Text style={[styles.errorText, { color: palette.rose }]}>{taskError}</Text> : null}

          <View style={{ marginTop: 10, gap: 8 }}>
            {data.tasks.length === 0 ? (
              <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                No actions queued. Add one above or extract from Meetings.
              </Text>
            ) : (
              data.tasks.map((task) => (
                <View
                  key={task.id}
                  style={[styles.taskRow, { backgroundColor: palette.inset, borderColor: palette.border }]}
                >
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      onToggleTask(task.id);
                    }}
                    accessibilityRole="checkbox"
                    accessibilityLabel={task.title}
                    accessibilityState={{ checked: task.completed }}
                    style={styles.taskCheckArea}
                  >
                    <Ionicons
                      name={task.completed ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={task.completed ? palette.emerald : palette.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.taskTitle,
                          {
                            color: task.completed ? palette.textMuted : palette.textPrimary,
                            textDecorationLine: task.completed ? 'line-through' : 'none',
                          },
                        ]}
                      >
                        {task.title}
                      </Text>
                      <Text style={[styles.taskMeta, { color: palette.textMuted }]}>
                        {task.category} · {task.dueHint}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => confirmDeleteTask(task.id, task.title)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete task ${task.title}`}
                    style={styles.deleteBtn}
                  >
                    <Ionicons name="trash-outline" size={17} color={palette.textMuted} />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        </Card>

        <Card palette={palette}>
          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Pipeline Funnel</Text>
          <Text style={[styles.cardSub, { color: palette.textMuted, marginBottom: 12 }]}>
            Tap any stage to inspect deals
          </Text>
          <NativeFunnelBars
            stages={computed.funnel}
            palette={palette}
            onSelectStage={() => {
              void Haptics.selectionAsync();
              onJumpToTab('Pipeline', { initialView: 'deals' });
            }}
          />
        </Card>

        <Card palette={palette}>
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Proactive Risk Radar</Text>
            <Text style={[styles.metaCount, { color: computed.stalled.length ? palette.amber : palette.emerald }]}>
              {computed.stalled.length} flag{computed.stalled.length === 1 ? '' : 's'}
            </Text>
          </View>
          {computed.stalled.length === 0 ? (
            <Text style={[styles.cardSub, { color: palette.textMuted, marginTop: 8 }]}>
              All open deals are moving smoothly with zero stall alerts.
            </Text>
          ) : (
            computed.stalled.map((d) => (
              <TouchableOpacity
                key={d.id}
                activeOpacity={0.72}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onJumpToTab('Pipeline', { initialView: 'deals' });
                }}
                accessibilityRole="button"
                accessibilityLabel={`Risk flag on ${d.companyName}. Tap to open Pipeline.`}
                style={[styles.alertRow, { backgroundColor: palette.inset, borderColor: palette.border }]}
              >
                <Ionicons name="warning-outline" size={18} color={palette.amber} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.alertTitle, { color: palette.textPrimary }]}>{d.companyName}</Text>
                  <Text style={[styles.alertDesc, { color: palette.textSecondary }]}>
                    {d.riskFlag || `Stalling in ${d.stage}`} · {formatInrCompactMobile(d.valueInr)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
              </TouchableOpacity>
            ))
          )}
        </Card>

        <View style={styles.quickRow}>
          <PrimaryButton
            label="Ask Flux AI"
            icon="sparkles"
            palette={palette}
            onPress={() => onJumpToTab('FluxAI')}
            style={{ flex: 1 }}
          />
          <SecondaryButton
            label="Extract Meeting"
            icon="document-text-outline"
            palette={palette}
            onPress={() => onJumpToTab('Meetings')}
            style={{ flex: 1 }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  syncBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4 },
  kpiGrid: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, padding: 14 },
  kpiLabel: { ...MOBILE_TYPOGRAPHY.metadata },
  kpiValue: { ...MOBILE_TYPOGRAPHY.metricHero, marginTop: 6 },
  kpiSub: { ...MOBILE_TYPOGRAPHY.supporting, fontSize: 12, marginTop: 4 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { ...MOBILE_TYPOGRAPHY.sectionTitle },
  cardSub: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 2 },
  metaCount: { ...MOBILE_TYPOGRAPHY.metadata },
  ringRow: { flexDirection: 'row', gap: 10 },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  taskInput: {
    ...MOBILE_TYPOGRAPHY.body,
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  addTaskBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: { ...MOBILE_TYPOGRAPHY.stateError, marginTop: 6 },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingLeft: 10,
    paddingRight: 2,
    minHeight: 54,
  },
  taskCheckArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  taskTitle: { ...MOBILE_TYPOGRAPHY.cardTitle, fontSize: 13.5, lineHeight: 19 },
  taskMeta: { ...MOBILE_TYPOGRAPHY.metadata, marginTop: 2 },
  deleteBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 10,
    minHeight: 54,
  },
  alertTitle: { ...MOBILE_TYPOGRAPHY.cardTitle, fontSize: 14 },
  alertDesc: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 2 },
  quickRow: { flexDirection: 'row', gap: 10 },
});
