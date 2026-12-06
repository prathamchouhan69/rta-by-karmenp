import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { formatInrCompactMobile, MOBILE_TYPOGRAPHY, type AppPalette } from '../theme';
import type { MobileAppData, MobileDealStage } from '../data/mobileStore';

const STAGES: MobileDealStage[] = ['discovery', 'qualified', 'proposal', 'negotiation', 'won'];

export const PipelineScreen: React.FC<{
  data: MobileAppData;
  palette: AppPalette;
  onAdvanceDeal: (dealId: string) => void;
}> = ({ data, palette, onAdvanceDeal }) => {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<'all' | MobileDealStage>('all');

  const filtered = useMemo(
    () => (filter === 'all' ? data.deals : data.deals.filter((d) => d.stage === filter)),
    [data.deals, filter],
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{
        paddingTop: Math.max(16, insets.top + 8),
        paddingHorizontal: 16,
        paddingBottom: 32,
        gap: 12,
      }}
    >
      <View>
        <Text style={[styles.eyebrow, { color: palette.cyan }]}>ACTIVE SALES PIPELINE</Text>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Deals &amp; <Text style={MOBILE_TYPOGRAPHY.editorialAccent}>Momentum</Text>
        </Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(['all', ...STAGES] as const).map((st) => {
          const active = filter === st;
          return (
            <TouchableOpacity
              key={st}
              onPress={() => {
                void Haptics.selectionAsync();
                setFilter(st);
              }}
              style={[
                styles.filterPill,
                {
                  backgroundColor: active ? palette.cyanSoft : palette.surface,
                  borderColor: active ? palette.cyan : palette.border,
                },
              ]}
            >
              <Text style={[styles.filterText, { color: active ? palette.cyan : palette.textSecondary }]}>
                {st.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {filtered.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.emptyText, { color: palette.textMuted }]}>No deals in this stage.</Text>
        </View>
      ) : (
        filtered.map((deal) => (
          <View key={deal.id} style={[styles.dealCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={styles.dealTop}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.company, { color: palette.textPrimary }]}>{deal.companyName}</Text>
                <Text style={[styles.dealTitle, { color: palette.textSecondary }]}>{deal.title}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.dealValue, { color: palette.cyan }]}>
                  {formatInrCompactMobile(deal.valueInr)}
                </Text>
                <Text style={[styles.dealProb, { color: palette.textMuted }]}>{deal.probability}% prob</Text>
              </View>
            </View>

            <Text style={[styles.nextStep, { color: palette.textMuted }]}>Next: {deal.nextStep}</Text>

            {deal.riskFlag ? (
              <View style={[styles.riskBadge, { backgroundColor: palette.amberSoft }]}>
                <Ionicons name="warning-outline" size={14} color={palette.amber} />
                <Text style={[styles.riskText, { color: palette.amber }]}>{deal.riskFlag}</Text>
              </View>
            ) : null}

            <View style={styles.dealFooter}>
              <View style={[styles.stageChip, { backgroundColor: palette.inset, borderColor: palette.border }]}>
                <Text style={[styles.stageText, { color: palette.textSecondary }]}>{deal.stage.toUpperCase()}</Text>
              </View>
              {deal.stage !== 'won' ? (
                <TouchableOpacity
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    onAdvanceDeal(deal.id);
                  }}
                  style={[styles.advanceBtn, { backgroundColor: palette.cyanSoft, borderColor: palette.cyan }]}
                >
                  <Text style={[styles.advanceText, { color: palette.cyan }]}>Advance Stage</Text>
                  <Ionicons name="arrow-forward" size={14} color={palette.cyan} />
                </TouchableOpacity>
              ) : (
                <Text style={[styles.wonLabel, { color: palette.emerald }]}>Closed Won</Text>
              )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  eyebrow: { ...MOBILE_TYPOGRAPHY.eyebrow },
  title: { ...MOBILE_TYPOGRAPHY.pageTitle, marginTop: 3 },
  filterPill: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  filterText: { ...MOBILE_TYPOGRAPHY.eyebrow },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 24, alignItems: 'center' },
  emptyText: { ...MOBILE_TYPOGRAPHY.stateTitle },
  dealCard: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  dealTop: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  company: { ...MOBILE_TYPOGRAPHY.cardTitle },
  dealTitle: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 2 },
  dealValue: { ...MOBILE_TYPOGRAPHY.metricInline },
  dealProb: { ...MOBILE_TYPOGRAPHY.metadata, marginTop: 2 },
  nextStep: { ...MOBILE_TYPOGRAPHY.supporting },
  riskBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  riskText: { ...MOBILE_TYPOGRAPHY.stateError, fontSize: 12, flex: 1 },
  dealFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  stageChip: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  stageText: { ...MOBILE_TYPOGRAPHY.eyebrow },
  advanceBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  advanceText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12.5 },
  wonLabel: { ...MOBILE_TYPOGRAPHY.metadata, fontWeight: '700' },
});
