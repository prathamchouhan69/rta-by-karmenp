import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { formatInrCompactMobile, MOBILE_TYPOGRAPHY, MONO_FONT, type AppPalette } from '../theme';
import type { MobileAppData } from '../data/mobileStore';
import { NativeForecastChart, NativeFunnelBars, NativeGoalRing } from '../components/BiCharts';

export interface BiHomeScreenProps {
  data: MobileAppData;
  palette: AppPalette;
  syncing: boolean;
  onSyncNow: () => void;
  onJumpToTab: (tab: 'FluxAI' | 'Pipeline' | 'Meetings') => void;
}

export const BiHomeScreen: React.FC<BiHomeScreenProps> = ({
  data,
  palette,
  syncing,
  onSyncNow,
  onJumpToTab,
}) => {
  const insets = useSafeAreaInsets();
  const [scenario, setScenario] = useState<'conservative' | 'base' | 'upside'>('base');

  const computed = useMemo(() => {
    const openDeals = data.deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
    const weighted = Math.round(openDeals.reduce((sum, d) => sum + d.valueInr * (d.probability / 100), 0));
    const totalOpen = openDeals.reduce((sum, d) => sum + d.valueInr, 0);
    const won = data.deals.filter((d) => d.stage === 'won').reduce((sum, d) => sum + d.valueInr, 0);
    const baseRun = Math.max(400_000, data.monthlyActualInr);

    const forecast = [
      { period: 'M-2', conservativeInr: baseRun * 0.86, baseInr: baseRun * 0.86, upsideInr: baseRun * 0.86 },
      { period: 'M-1', conservativeInr: baseRun * 0.94, baseInr: baseRun * 0.94, upsideInr: baseRun * 0.94 },
      { period: 'Now', conservativeInr: baseRun, baseInr: baseRun, upsideInr: baseRun },
      {
        period: 'M+1',
        conservativeInr: baseRun * 0.92 + weighted * 0.12,
        baseInr: baseRun * 1.04 + weighted * 0.22,
        upsideInr: baseRun * 1.15 + weighted * 0.34,
      },
      {
        period: 'M+2',
        conservativeInr: baseRun * 0.96 + weighted * 0.16,
        baseInr: baseRun * 1.11 + weighted * 0.28,
        upsideInr: baseRun * 1.24 + weighted * 0.42,
      },
      {
        period: 'M+3',
        conservativeInr: baseRun * 1.01 + weighted * 0.18,
        baseInr: baseRun * 1.18 + weighted * 0.33,
        upsideInr: baseRun * 1.34 + weighted * 0.48,
      },
    ];

    const totals90d = {
      conservative: Math.round(forecast.slice(3).reduce((s, p) => s + p.conservativeInr, 0)),
      base: Math.round(forecast.slice(3).reduce((s, p) => s + p.baseInr, 0)),
      upside: Math.round(forecast.slice(3).reduce((s, p) => s + p.upsideInr, 0)),
    };

    const stageLabels: Array<{ key: string; label: string }> = [
      { key: 'discovery', label: 'Discovery' },
      { key: 'qualified', label: 'Qualified' },
      { key: 'proposal', label: 'Proposal' },
      { key: 'negotiation', label: 'Negotiation' },
      { key: 'won', label: 'Won' },
    ];
    const funnel = stageLabels.map(({ key, label }) => {
      const matched = data.deals.filter((d) => d.stage === key);
      return {
        stage: label,
        count: matched.length,
        totalInr: matched.reduce((s, d) => s + d.valueInr, 0),
        weightedInr: Math.round(matched.reduce((s, d) => s + d.valueInr * (d.probability / 100), 0)),
      };
    });

    const stalled = openDeals.filter((d) => d.momentum === 'stalling' || d.momentum === 'at_risk' || Boolean(d.riskFlag));
    const attainmentPct = Math.min(100, Math.round((data.monthlyActualInr / Math.max(1, data.monthlyTargetInr)) * 100));
    const completedTasks = data.tasks.filter((t) => t.completed).length;
    const taskPct = data.tasks.length > 0 ? Math.round((completedTasks / data.tasks.length) * 100) : 0;

    return { weighted, totalOpen, won, forecast, totals90d, funnel, stalled, attainmentPct, taskPct };
  }, [data]);

  const handleScenario = (next: 'conservative' | 'base' | 'upside') => {
    void Haptics.selectionAsync();
    setScenario(next);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{
        paddingTop: Math.max(16, insets.top + 8),
        paddingBottom: 28,
        paddingHorizontal: 16,
        gap: 14,
      }}
      refreshControl={
        <RefreshControl refreshing={syncing} onRefresh={onSyncNow} tintColor={palette.cyan} />
      }
    >
      {/* Dynamic Island Safe-Area Executive Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: palette.cyan }]}>ṚTA BY KARM · EXECUTIVE BI</Text>
          <Text style={[styles.pageTitle, { color: palette.textPrimary }]}>
            Good day, <Text style={MOBILE_TYPOGRAPHY.editorialAccent}>{data.operatorName}</Text>
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onSyncNow();
          }}
          accessibilityRole="button"
          accessibilityLabel="Sync workspace data"
          style={[styles.syncBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Ionicons name="sync-outline" size={18} color={palette.cyan} />
          {data.queuedSyncCount > 0 ? (
            <View style={[styles.badgeDot, { backgroundColor: palette.amber }]} />
          ) : null}
        </TouchableOpacity>
      </View>

      {/* KPI Grid */}
      <View style={styles.kpiGrid}>
        <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>WEIGHTED PIPELINE</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {formatInrCompactMobile(computed.weighted)}
          </Text>
          <Text style={[styles.kpiSub, { color: palette.textMuted }]}>
            of {formatInrCompactMobile(computed.totalOpen)} open
          </Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>90D {scenario.toUpperCase()}</Text>
          <Text style={[styles.kpiValue, { color: palette.cyan }]}>
            {formatInrCompactMobile(computed.totals90d[scenario])}
          </Text>
          <Text style={[styles.kpiSub, { color: palette.textMuted }]}>
            Won {formatInrCompactMobile(computed.won)}
          </Text>
        </View>
      </View>

      {/* Multi-Scenario Forecast Card */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.cardHead}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>90-Day Revenue Forecast</Text>
            <Text style={[styles.cardSub, { color: palette.textMuted }]}>Tap scenario to compare trajectory</Text>
          </View>
        </View>

        <View style={[styles.segmentRow, { backgroundColor: palette.inset, borderColor: palette.border }]}>
          {(['conservative', 'base', 'upside'] as const).map((sc) => {
            const active = scenario === sc;
            return (
              <TouchableOpacity
                key={sc}
                onPress={() => handleScenario(sc)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: palette.violetSoft, borderColor: palette.violet },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? palette.violet : palette.textMuted },
                  ]}
                >
                  {sc.charAt(0).toUpperCase() + sc.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ marginTop: 12 }}>
          <NativeForecastChart data={computed.forecast} scenario={scenario} palette={palette} />
        </View>
      </View>

      {/* Goal Attainment Rings */}
      <View style={styles.ringRow}>
        <NativeGoalRing
          pct={computed.attainmentPct}
          label="Monthly Target"
          sublabel={formatInrCompactMobile(data.monthlyActualInr)}
          color={palette.cyan}
          palette={palette}
        />
        <NativeGoalRing
          pct={computed.taskPct}
          label="Today’s Plan"
          sublabel={`${data.tasks.filter((t) => t.completed).length}/${data.tasks.length} done`}
          color={palette.violet}
          palette={palette}
        />
      </View>

      {/* Pipeline Funnel */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Pipeline Funnel</Text>
        <Text style={[styles.cardSub, { color: palette.textMuted, marginBottom: 12 }]}>
          Tap any stage to inspect deals in Pipeline
        </Text>
        <NativeFunnelBars
          stages={computed.funnel}
          palette={palette}
          onSelectStage={() => {
            void Haptics.selectionAsync();
            onJumpToTab('Pipeline');
          }}
        />
      </View>

      {/* Anomaly Radar */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.cardHead}>
          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Proactive Risk Radar</Text>
          <View style={[styles.pill, { backgroundColor: computed.stalled.length ? palette.amberSoft : palette.cyanSoft }]}>
            <Text style={[styles.pillText, { color: computed.stalled.length ? palette.amber : palette.cyan }]}>
              {computed.stalled.length} FLAG{computed.stalled.length === 1 ? '' : 'S'}
            </Text>
          </View>
        </View>
        {computed.stalled.length === 0 ? (
          <Text style={[styles.cardSub, { color: palette.textMuted, marginTop: 8 }]}>
            All open deals are moving smoothly with zero stall alerts.
          </Text>
        ) : (
          computed.stalled.map((d) => (
            <TouchableOpacity
              key={d.id}
              onPress={() => {
                void Haptics.selectionAsync();
                onJumpToTab('Pipeline');
              }}
              style={[styles.alertRow, { backgroundColor: palette.inset, borderColor: palette.border }]}
            >
              <Ionicons name="warning-outline" size={18} color={palette.amber} style={{ marginTop: 2 }} />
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
      </View>

      {/* Quick Actions */}
      <View style={styles.quickRow}>
        <TouchableOpacity
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onJumpToTab('FluxAI');
          }}
          style={[styles.primaryCta, { backgroundColor: palette.cyan }]}
        >
          <Ionicons name="sparkles" size={16} color="#041016" />
          <Text style={styles.primaryCtaText}>Ask Flux AI</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onJumpToTab('Meetings');
          }}
          style={[styles.secondaryCta, { backgroundColor: palette.surface, borderColor: palette.borderStrong }]}
        >
          <Ionicons name="document-text-outline" size={16} color={palette.textPrimary} />
          <Text style={[styles.secondaryCtaText, { color: palette.textPrimary }]}>Extract Meeting</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  eyebrow: { ...MOBILE_TYPOGRAPHY.eyebrow },
  pageTitle: { ...MOBILE_TYPOGRAPHY.pageTitle, marginTop: 3 },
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
  kpiCard: { flex: 1, borderRadius: 18, borderWidth: 1, padding: 14 },
  kpiLabel: { ...MOBILE_TYPOGRAPHY.eyebrow },
  kpiValue: { ...MOBILE_TYPOGRAPHY.metricHero, marginTop: 6 },
  kpiSub: { ...MOBILE_TYPOGRAPHY.supporting, fontSize: 12, marginTop: 4 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { ...MOBILE_TYPOGRAPHY.sectionTitle },
  cardSub: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 2 },
  segmentRow: { flexDirection: 'row', borderRadius: 12, borderWidth: 1, padding: 3, marginTop: 12 },
  segmentBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12.5 },
  ringRow: { flexDirection: 'row', gap: 10 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { ...MOBILE_TYPOGRAPHY.eyebrow, fontFamily: MONO_FONT },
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
  primaryCta: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryCtaText: { ...MOBILE_TYPOGRAPHY.cta, color: '#041016' },
  secondaryCta: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryCtaText: { ...MOBILE_TYPOGRAPHY.cta, fontWeight: '600' },
});
