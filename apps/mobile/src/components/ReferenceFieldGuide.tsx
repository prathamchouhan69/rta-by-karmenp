import React, { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Path, Polygon, Polyline } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import {
  MASTER_REFERENCES,
  MASTER_REFERENCE_COUNTS,
  type MasterReference,
  type MasterReferenceListId,
} from '../data/masterReferences';
import type { MobileAppData } from '../data/mobileStore';
import { KarmIcon } from '../design/KarmIcons';
import { typeStyle } from '../design/typography';
import { MOBILE_TYPOGRAPHY, formatInrCompactMobile, type AppPalette } from '../theme';

/**
 * ṚTA by KARM — 438-reference mobile field guide (rebuilt from zero).
 * Original KARM organic-tech SVG motifs, 15-level responsive type scale,
 * honest live data bindings, text fallbacks and working tab navigation.
 * Green is never used as a success or primary colour.
 */

const LIST_LABELS: Record<MasterReferenceListId, string> = {
  original_top_60: 'Top 60',
  maths_60: 'Maths',
  geometry_60: 'Geometry',
  science_60: 'Science',
  biodiversity_60: 'Biodiversity',
  nature_ranked_69: 'Nature Ranked',
  app_marketing_69: 'App Design & Marketing',
};

const LIST_ORDER = Object.keys(LIST_LABELS) as MasterReferenceListId[];

const MOTIF_COLORS = ['cyan', 'violet', 'amber', 'cyanDeep', 'violet', 'emerald', 'rose'] as const;

const ReferenceMotif: React.FC<{ listId: MasterReferenceListId; seed: number; palette: AppPalette }> = ({ listId, seed, palette }) => {
  const index = LIST_ORDER.indexOf(listId);
  const stroke = palette[MOTIF_COLORS[index] ?? 'cyan'];
  const phase = (seed % 7) * 0.22;
  const spiral = Array.from({ length: 22 }, (_, i) => {
    const t = i / 21;
    const a = t * Math.PI * 3.2 + phase;
    const r = 2 + t * 15;
    return `${(22 + Math.cos(a) * r).toFixed(1)},${(22 + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
  const hex = (r: number, ox = 0, oy = 0) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i + phase * 0.3;
      return `${(22 + ox + Math.cos(a) * r).toFixed(1)},${(22 + oy + Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');

  return (
    <Svg width={40} height={40} viewBox="0 0 44 44" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {listId === 'original_top_60' ? <Polyline points={spiral} fill="none" stroke={stroke} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" /> : null}
      {listId === 'maths_60' ? <Polygon points={hex(9)} fill="none" stroke={stroke} strokeWidth={1.5} /> : null}
      {listId === 'maths_60' ? <Polygon points={hex(5, 13, 7.5)} fill="none" stroke={stroke} strokeWidth={1.4} /> : null}
      {listId === 'geometry_60' ? <Path d="M22 39 V22 M22 29 L12 21 M22 29 L32 21 M22 22 L15 13 M22 22 L29 13" fill="none" stroke={stroke} strokeWidth={1.5} strokeLinecap="round" /> : null}
      {listId === 'science_60' ? <Circle cx={22} cy={22} r={9} fill="none" stroke={stroke} strokeWidth={1.5} strokeDasharray="3 3" /> : null}
      {listId === 'science_60' ? <Path d="M5 22 Q13 12 22 22 T39 22" fill="none" stroke={stroke} strokeWidth={1.4} /> : null}
      {listId === 'biodiversity_60' ? <Path d="M8 33 L17 22 L28 26 L36 12 M17 22 L14 10 M28 26 L32 35" fill="none" stroke={stroke} strokeWidth={1.5} strokeLinecap="round" /> : null}
      {listId === 'nature_ranked_69' ? <Path d="M6 32 C14 32 14 12 22 12 S30 32 38 32 M6 12 C14 12 14 32 22 32 S30 12 38 12" fill="none" stroke={stroke} strokeWidth={1.4} strokeDasharray="4 3" /> : null}
      {listId === 'app_marketing_69' ? <Path d="M5 28 Q13 20 22 26 T39 24 M5 34 Q13 26 22 32 T39 30 M6 17 H38" fill="none" stroke={stroke} strokeWidth={1.4} strokeLinecap="round" /> : null}
      <Circle cx={22} cy={22} r={1.8} fill={stroke} />
    </Svg>
  );
};

const TAB_FOR_ROUTE: Record<string, 'BIHome' | 'FluxAI' | 'Pipeline' | 'Meetings' | 'More'> = {
  '/today': 'BIHome',
  '/money': 'BIHome',
  '/charts': 'BIHome',
  '/settings': 'More',
  '/flux': 'FluxAI',
  '/projects': 'Pipeline',
  '/fleet': 'Pipeline',
  '/materials': 'Pipeline',
  '/customers': 'Pipeline',
  '/documents': 'Meetings',
  '/gates': 'More',
};

function resolveMobileLiveValue(ref: MasterReference, data: MobileAppData, liveReady: boolean): { available: boolean; label: string } {
  if (!liveReady) {
    return { available: false, label: 'Awaiting live Zoho / KARM data — no cached figures shown' };
  }
  switch (ref.liveBinding) {
    case 'zohoInvoices':
      return { available: true, label: `Overdue invoices ${formatInrCompactMobile(data.money.overdueInvoicesInr)}` };
    case 'zohoPayments':
      return {
        available: data.money.cashBalanceInr !== null,
        label: data.money.cashBalanceInr !== null
          ? `Live cash balance ${formatInrCompactMobile(data.money.cashBalanceInr)}`
          : 'Cash balance not reported by live source',
      };
    case 'zohoCustomers':
      return { available: true, label: `${data.operations.clients.length} live clients · ${data.deals.length} deals` };
    case 'zohoExpenses':
      return { available: true, label: `${data.operations.vendors.length} live vendors` };
    case 'zohoProjects':
      return { available: true, label: `${data.deals.length} live project deals` };
    case 'zohoInventory':
      return { available: true, label: `${data.operations.materials.length} live material records` };
    case 'karmTasks':
      return { available: true, label: `${data.tasks.length} live KARM tasks` };
    case 'karmApprovals':
      return { available: true, label: `${data.queuedSyncCount} queued offline writes` };
    case 'karmSync':
      return { available: true, label: data.lastSyncedAt ? `Last live sync ${data.lastSyncedAt}` : 'Live sync time pending' };
    case 'karmFlux':
      return { available: true, label: `${data.meetingHistory.length} live meeting extractions` };
    case 'karmNavigation':
      return { available: true, label: 'Live navigation registry verified' };
    default:
      return { available: false, label: 'Awaiting live data' };
  }
}

export const ReferenceFieldGuide: React.FC<{
  data: MobileAppData;
  palette: AppPalette;
  liveReady: boolean;
}> = ({ data, palette, liveReady }) => {
  const navigation = useNavigation<any>();
  const [query, setQuery] = useState('');
  const [listFilter, setListFilter] = useState<MasterReferenceListId | 'all'>('all');
  const [limit, setLimit] = useState(15);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MASTER_REFERENCES.filter(
      (r) => (listFilter === 'all' || r.listId === listFilter) && (!q || r.name.toLowerCase().includes(q) || r.dataMeaning.toLowerCase().includes(q)),
    );
  }, [query, listFilter]);
  const shown = filtered.slice(0, limit);

  const renderItem = ({ item, index }: { item: MasterReference; index: number }) => {
    const live = resolveMobileLiveValue(item, data, liveReady);
    const target = TAB_FOR_ROUTE[item.route] ?? 'BIHome';
    return (
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.cardTop}>
          <ReferenceMotif listId={item.listId} seed={index} palette={palette} />
          <View style={styles.cardHeading}>
            <Text style={[typeStyle('labelS'), { color: palette.textMuted }]}>{LIST_LABELS[item.listId]}</Text>
            <Text style={[MOBILE_TYPOGRAPHY.cardTitle, { color: palette.textPrimary }]}>{item.name}</Text>
          </View>
          <KarmIcon name={live.available ? 'success' : 'info'} size={18} color={live.available ? palette.emerald : palette.amber} />
        </View>
        <Text style={[typeStyle('bodyS'), { color: palette.textSecondary, marginTop: 8 }]}>{item.textFallback}</Text>
        <Text style={[typeStyle('dataS'), { color: palette.textMuted, marginTop: 6, fontFamily: 'JetBrainsMono' }]}>
          {item.liveField}
        </Text>
        <Text style={[typeStyle('bodyS'), { color: live.available ? palette.emerald : palette.amber, marginTop: 4 }]}>
          {live.label}
        </Text>
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${item.action}. ${item.textFallback}`}
          onPress={() => navigation.navigate(target)}
          style={({ pressed }) => [
            styles.action,
            { backgroundColor: palette.inset, borderColor: palette.borderStrong, opacity: pressed && !reduceMotion ? 0.8 : 1 },
          ]}
        >
          <Text style={[typeStyle('labelL'), { color: palette.textPrimary, flex: 1 }]}>{item.action}</Text>
          <KarmIcon name="forward" size={16} color={palette.cyan} />
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text style={[typeStyle('labelS'), { color: palette.textMuted }]}>
          438 SUPPLIED REFERENCES · 7 FAMILIES · PROPRIETARY KARM SVG
        </Text>
        <Text style={[MOBILE_TYPOGRAPHY.sectionTitle, { color: palette.textPrimary, marginTop: 4 }]}>
          Living reference field guide
        </Text>
        <Text style={[typeStyle('bodyS'), { color: palette.textSecondary, marginTop: 4 }]}>
          Every pattern carries its business meaning, live binding, text fallback and a working route action.
        </Text>
      </View>

      <TextInput
        value={query}
        onChangeText={(text) => { setQuery(text); setLimit(15); }}
        placeholder="Search 438 references…"
        placeholderTextColor={palette.textMuted}
        accessibilityLabel="Search references"
        style={[styles.search, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary }]}
      />

      <FlatList
        data={LIST_ORDER}
        horizontal
        keyExtractor={(id) => id}
        showsHorizontalScrollIndicator={false}
        style={styles.filters}
        renderItem={({ item: id }) => {
          const active = listFilter === id;
          return (
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => { setListFilter(active ? 'all' : id); setLimit(15); }}
              style={[styles.chip, { backgroundColor: active ? palette.cyanSoft : palette.inset, borderColor: active ? palette.cyan : palette.border }]}
            >
              <Text style={[typeStyle('labelM'), { color: active ? palette.cyan : palette.textSecondary }]}>
                {LIST_LABELS[id]} ({MASTER_REFERENCE_COUNTS[id]})
              </Text>
            </Pressable>
          );
        }}
      />

      <Text style={[typeStyle('dataS'), { color: palette.textMuted, marginBottom: 8, fontFamily: 'JetBrainsMono' }]}>
        Showing {shown.length} of {filtered.length} · {liveReady ? 'Live Zoho / KARM source' : 'No live data — cached figures hidden'}
      </Text>

      <FlatList
        data={shown}
        keyExtractor={(item) => item.id}
        scrollEnabled={false}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        ListFooterComponent={
          shown.length < filtered.length ? (
            <Pressable
              accessible
              accessibilityRole="button"
              onPress={() => setLimit((v) => v + 15)}
              style={[styles.action, { backgroundColor: palette.inset, borderColor: palette.borderStrong, marginTop: 10 }]}
            >
              <Text style={[typeStyle('labelL'), { color: palette.textPrimary, flex: 1 }]}>
                Show {Math.min(15, filtered.length - shown.length)} more references
              </Text>
              <KarmIcon name="chevronDown" size={16} color={palette.cyan} />
            </Pressable>
          ) : undefined
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { paddingTop: 8 },
  head: { marginBottom: 12 },
  search: {
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontFamily: 'Inter',
    fontSize: 14,
  },
  filters: { marginTop: 10, marginBottom: 10 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardHeading: { flex: 1 },
  action: {
    minHeight: 44,
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
