import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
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
import { formatInrCompactMobile, MOBILE_TYPOGRAPHY, MONO_FONT, type AppPalette } from '../theme';
import {
  loadMobileZohoSnapshot,
  type MobileAppData,
  type MobileDeal,
  type MobileDealStage,
  type MobileZohoSnapshot,
} from '../data/mobileStore';
import { NativeMonthlyBars } from '../components/BiCharts';
import {
  Card,
  FeedbackBanner,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  SegmentBar,
} from '../components/SharedUi';

const STAGES: MobileDealStage[] = ['discovery', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

export const PipelineScreen: React.FC<{
  data: MobileAppData;
  apiBaseUrl: string;
  palette: AppPalette;
  syncing: boolean;
  requestedView?: 'deals' | 'money';
  onSyncNow: () => void;
  onAdvanceDeal: (dealId: string) => void;
  onMarkLost: (dealId: string) => void;
  onAddDeal: (deal: Omit<MobileDeal, 'id'>) => void;
}> = ({ data, apiBaseUrl, palette, syncing, requestedView, onSyncNow, onAdvanceDeal, onMarkLost, onAddDeal }) => {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<'deals' | 'money'>(requestedView ?? 'deals');
  const [filter, setFilter] = useState<'all' | MobileDealStage>('all');
  const [search, setSearch] = useState('');
  const [showNewDeal, setShowNewDeal] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'success' | 'warning' | 'info' } | null>(null);
  const [zohoSnap, setZohoSnap] = useState<MobileZohoSnapshot | null>(null);
  const [zohoLoading, setZohoLoading] = useState(false);
  const [zohoDocTab, setZohoDocTab] = useState<'invoices' | 'bills'>('invoices');

  const [company, setCompany] = useState('');
  const [title, setTitle] = useState('');
  const [valueStr, setValueStr] = useState('1500000');
  const [nextStep, setNextStep] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (requestedView) {
      setView(requestedView);
    }
  }, [requestedView]);

  const refreshZohoSnapshot = async () => {
    setZohoLoading(true);
    try {
      const snap = await loadMobileZohoSnapshot(apiBaseUrl);
      setZohoSnap(snap);
    } finally {
      setZohoLoading(false);
    }
  };

  useEffect(() => {
    if (view === 'money') {
      void refreshZohoSnapshot();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, apiBaseUrl]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.deals.filter((d) => {
      if (filter !== 'all' && d.stage !== filter) return false;
      if (!q) return true;
      return (
        d.companyName.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.nextStep.toLowerCase().includes(q)
      );
    });
  }, [data.deals, filter, search]);

  const filteredTotal = useMemo(() => filtered.reduce((sum, d) => sum + d.valueInr, 0), [filtered]);

  const handleCreateDeal = () => {
    const val = Number(valueStr.replace(/[^0-9.]/g, ''));
    if (company.trim().length < 2 || title.trim().length < 3 || !Number.isFinite(val) || val <= 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setFormError('Enter a company name, deal title, and positive value in INR.');
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onAddDeal({
      companyName: company.trim(),
      title: title.trim(),
      stage: 'discovery',
      valueInr: Math.round(val),
      probability: 25,
      momentum: 'steady',
      nextStep: nextStep.trim() || 'Schedule discovery & BOQ review call',
    });
    setNotice({ message: `Added "${company.trim()}" to Discovery.`, tone: 'success' });
    setCompany('');
    setTitle('');
    setValueStr('1500000');
    setNextStep('');
    setFormError(null);
    setShowNewDeal(false);
  };

  const confirmMarkLost = (deal: MobileDeal) => {
    Alert.alert('Mark Deal as Lost?', `Move "${deal.companyName}" to Lost (0% probability)?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark Lost',
        style: 'destructive',
        onPress: () => {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          onMarkLost(deal.id);
          setNotice({ message: `"${deal.companyName}" marked as Lost.`, tone: 'warning' });
        },
      },
    ]);
  };

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: palette.bg }}
        contentContainerStyle={{
          paddingTop: Math.max(16, insets.top + 8),
          paddingHorizontal: 16,
          paddingBottom: 32,
          gap: 12,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        refreshControl={<RefreshControl refreshing={syncing} onRefresh={onSyncNow} tintColor={palette.cyan} />}
      >
        <ScreenHeader
          eyebrow={view === 'deals' ? 'Active Sales Pipeline' : 'Money & Receivables'}
          titlePrefix={view === 'deals' ? 'Deals &' : 'Cash &'}
          titleAccent={view === 'deals' ? 'Momentum' : 'Aging'}
          palette={palette}
          right={
            view === 'deals' ? (
              <TouchableOpacity
                activeOpacity={0.76}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowNewDeal(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Add new deal"
                style={[styles.addBtn, { backgroundColor: palette.cyan }]}
              >
                <Ionicons name="add" size={24} color={palette.onAccent} />
              </TouchableOpacity>
            ) : null
          }
        />

        <FeedbackBanner
          message={notice?.message ?? null}
          tone={notice?.tone ?? 'info'}
          palette={palette}
          onDismiss={() => setNotice(null)}
        />

        <SegmentBar
          options={[
            { key: 'deals', label: `Deals (${data.deals.length})` },
            { key: 'money', label: 'Money & Aging' },
          ]}
          value={view}
          onChange={setView}
          palette={palette}
        />

        {view === 'deals' ? (
          <>
            <View style={[styles.searchBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Ionicons name="search-outline" size={16} color={palette.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search company, deal, or next step…"
                placeholderTextColor={palette.textMuted}
                accessibilityLabel="Search pipeline deals"
                style={[styles.searchInput, { color: palette.textPrimary }]}
              />
              {search ? (
                <TouchableOpacity
                  onPress={() => setSearch('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  style={styles.clearBtn}
                >
                  <Ionicons name="close-circle" size={19} color={palette.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(['all', ...STAGES] as const).map((st) => {
                const active = filter === st;
                return (
                  <TouchableOpacity
                    key={st}
                    activeOpacity={0.72}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setFilter(st);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Filter deals by ${st}`}
                    style={[
                      styles.filterTab,
                      {
                        backgroundColor: active ? palette.cyanSoft : palette.surface,
                        borderColor: active ? palette.cyan : palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.filterText, { color: active ? palette.cyan : palette.textSecondary }]}>
                      {st.charAt(0).toUpperCase() + st.slice(1)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.summaryRow}>
              <Text style={[styles.summaryMeta, { color: palette.textMuted }]}>
                Showing {filtered.length} deal{filtered.length === 1 ? '' : 's'}
              </Text>
              <Text style={[styles.summaryVal, { color: palette.textPrimary }]}>
                Total {formatInrCompactMobile(filteredTotal)}
              </Text>
            </View>

            {filtered.length === 0 ? (
              <Card palette={palette} style={{ alignItems: 'center', paddingVertical: 28 }}>
                <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                  No deals match this filter.
                </Text>
              </Card>
            ) : (
              filtered.map((deal) => (
                <Card key={deal.id} palette={palette} style={{ gap: 10 }}>
                  <View style={styles.dealTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.company, { color: palette.textPrimary }]}>{deal.companyName}</Text>
                      <Text style={[styles.dealTitle, { color: palette.textSecondary }]}>{deal.title}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.dealValue, { color: palette.cyan }]}>
                        {formatInrCompactMobile(deal.valueInr)}
                      </Text>
                      <Text style={[styles.dealProb, { color: palette.textMuted }]}>
                        {deal.probability}% · {deal.momentum}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.nextStep, { color: palette.textMuted }]}>Next: {deal.nextStep}</Text>

                  {deal.riskFlag ? (
                    <View style={[styles.riskBox, { backgroundColor: palette.amberSoft }]}>
                      <Ionicons name="warning-outline" size={14} color={palette.amber} />
                      <Text style={[styles.riskText, { color: palette.amber }]}>{deal.riskFlag}</Text>
                    </View>
                  ) : null}

                  <View style={styles.dealFooter}>
                    <Text
                      style={[
                        styles.stageLabel,
                        {
                          color:
                            deal.stage === 'won'
                              ? palette.emerald
                              : deal.stage === 'lost'
                                ? palette.rose
                                : palette.textSecondary,
                        },
                      ]}
                    >
                      Stage · {deal.stage.charAt(0).toUpperCase() + deal.stage.slice(1)}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {deal.stage !== 'won' && deal.stage !== 'lost' ? (
                        <TouchableOpacity
                          activeOpacity={0.72}
                          onPress={() => confirmMarkLost(deal)}
                          accessibilityRole="button"
                          accessibilityLabel={`Mark ${deal.companyName} as lost`}
                          style={[styles.miniBtn, { borderColor: palette.borderStrong }]}
                        >
                          <Text style={[styles.miniBtnText, { color: palette.rose }]}>Lost</Text>
                        </TouchableOpacity>
                      ) : null}
                      {deal.stage !== 'won' ? (
                        <TouchableOpacity
                          activeOpacity={0.72}
                          onPress={() => {
                            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                            onAdvanceDeal(deal.id);
                            setNotice({
                              message:
                                deal.stage === 'lost'
                                  ? `Reopened "${deal.companyName}" in Discovery.`
                                  : `Advanced "${deal.companyName}" to next stage.`,
                              tone: 'success',
                            });
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={
                            deal.stage === 'lost'
                              ? `Reopen ${deal.companyName}`
                              : `Advance ${deal.companyName} to next stage`
                          }
                          style={[
                            styles.miniBtn,
                            { backgroundColor: palette.cyanSoft, borderColor: palette.cyan },
                          ]}
                        >
                          <Text style={[styles.miniBtnText, { color: palette.cyan }]}>
                            {deal.stage === 'lost' ? 'Reopen' : 'Advance'}
                          </Text>
                          <Ionicons name="arrow-forward" size={14} color={palette.cyan} />
                        </TouchableOpacity>
                      ) : (
                        <Text style={[styles.wonText, { color: palette.emerald }]}>Closed Won</Text>
                      )}
                    </View>
                  </View>
                </Card>
              ))
            )}
          </>
        ) : (
          <>
            <View style={styles.kpiPair}>
              <Card palette={palette} style={{ flex: 1, padding: 14 }}>
                <Text style={[styles.dealProb, { color: palette.textMuted }]}>Cash Balance</Text>
                <Text style={[styles.moneyBig, { color: palette.emerald }]}>
                  {formatInrCompactMobile(data.money.cashBalanceInr)}
                </Text>
              </Card>
              <Card palette={palette} style={{ flex: 1, padding: 14 }}>
                <Text style={[styles.dealProb, { color: palette.textMuted }]}>Overdue</Text>
                <Text style={[styles.moneyBig, { color: palette.rose }]}>
                  {formatInrCompactMobile(data.money.overdueInvoicesInr)}
                </Text>
              </Card>
            </View>

            <View style={styles.kpiPair}>
              <Card palette={palette} style={{ flex: 1, padding: 14 }}>
                <Text style={[styles.dealProb, { color: palette.textMuted }]}>Receivables</Text>
                <Text style={[styles.moneyMed, { color: palette.cyan }]}>
                  {formatInrCompactMobile(data.money.receivablesInr)}
                </Text>
              </Card>
              <Card palette={palette} style={{ flex: 1, padding: 14 }}>
                <Text style={[styles.dealProb, { color: palette.textMuted }]}>Payables</Text>
                <Text style={[styles.moneyMed, { color: palette.amber }]}>
                  {formatInrCompactMobile(data.money.payablesInr)}
                </Text>
              </Card>
            </View>

            <Card palette={palette} style={{ gap: 10 }}>
              <View style={styles.summaryRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.company, { color: palette.textPrimary }]}>Live Zoho Books</Text>
                  <Text style={[styles.dealProb, { color: palette.textMuted }]}>
                    {zohoSnap?.connected
                      ? `${zohoSnap.organizationName || 'Main Org'} · ${(zohoSnap.dc || 'in').toUpperCase()} · ${zohoSnap.overdueCount} overdue`
                      : zohoLoading
                        ? 'Checking live Zoho Books connection…'
                        : 'Direct read-only feed from your backend server'}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.72}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    void refreshZohoSnapshot();
                  }}
                  disabled={zohoLoading}
                  accessibilityRole="button"
                  accessibilityLabel="Refresh live Zoho Books invoices"
                  style={[styles.miniBtn, { borderColor: palette.borderStrong }]}
                >
                  <Ionicons name="refresh" size={14} color={palette.cyan} />
                  <Text style={[styles.miniBtnText, { color: palette.cyan }]}>
                    {zohoLoading ? 'Syncing' : 'Sync'}
                  </Text>
                </TouchableOpacity>
              </View>

              {zohoSnap?.connected ? (
                <>
                  <SegmentBar
                    options={[
                      { key: 'invoices', label: `Invoices (${zohoSnap.invoices.length})` },
                      { key: 'bills', label: `Bills (${zohoSnap.bills.length})` },
                    ]}
                    value={zohoDocTab}
                    onChange={setZohoDocTab}
                    palette={palette}
                  />

                  {zohoDocTab === 'invoices' ? (
                    zohoSnap.invoices.length === 0 ? (
                      <Text style={[styles.nextStep, { color: palette.textMuted }]}>
                        No invoices returned from Zoho Books yet.
                      </Text>
                    ) : (
                      zohoSnap.invoices.slice(0, 12).map((inv) => {
                        const isOverdue = inv.status === 'overdue';
                        const isPaid = inv.status === 'paid';
                        return (
                          <View
                            key={inv.id || inv.number}
                            style={[styles.zohoRow, { borderTopColor: palette.border }]}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.zohoNum, { color: palette.textPrimary }]}>{inv.number}</Text>
                              <Text style={[styles.dealProb, { color: palette.textSecondary }]} numberOfLines={1}>
                                {inv.customer}
                              </Text>
                              <Text style={[styles.dealProb, { color: palette.textMuted }]}>
                                Due {inv.dueDate || '—'} ·{' '}
                                <Text
                                  style={{
                                    color: isOverdue
                                      ? palette.rose
                                      : isPaid
                                        ? palette.emerald
                                        : palette.cyan,
                                    fontWeight: '700',
                                  }}
                                >
                                  {inv.status.toUpperCase()}
                                </Text>
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text style={[styles.zohoAmt, { color: palette.textPrimary }]}>{inv.total}</Text>
                              <Text style={[styles.dealProb, { color: isOverdue ? palette.rose : palette.textMuted }]}>
                                Bal {inv.balance}
                              </Text>
                            </View>
                          </View>
                        );
                      })
                    )
                  ) : zohoSnap.bills.length === 0 ? (
                    <Text style={[styles.nextStep, { color: palette.textMuted }]}>
                      No vendor bills returned from Zoho Books yet.
                    </Text>
                  ) : (
                    zohoSnap.bills.slice(0, 12).map((bill) => {
                      const isOverdue = bill.status === 'overdue';
                      const isPaid = bill.status === 'paid';
                      return (
                        <View
                          key={bill.id || bill.number}
                          style={[styles.zohoRow, { borderTopColor: palette.border }]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.zohoNum, { color: palette.textPrimary }]}>{bill.number}</Text>
                            <Text style={[styles.dealProb, { color: palette.textSecondary }]} numberOfLines={1}>
                              {bill.vendor}
                            </Text>
                            <Text style={[styles.dealProb, { color: palette.textMuted }]}>
                              Due {bill.dueDate || '—'} ·{' '}
                              <Text
                                style={{
                                  color: isOverdue
                                    ? palette.rose
                                    : isPaid
                                      ? palette.emerald
                                      : palette.amber,
                                  fontWeight: '700',
                                }}
                              >
                                {bill.status.toUpperCase()}
                              </Text>
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={[styles.zohoAmt, { color: palette.textPrimary }]}>{bill.total}</Text>
                            <Text style={[styles.dealProb, { color: isOverdue ? palette.rose : palette.textMuted }]}>
                              Bal {bill.balance}
                            </Text>
                          </View>
                        </View>
                      );
                    })
                  )}
                </>
              ) : (
                <View style={[styles.riskBox, { backgroundColor: palette.amberSoft }]}>
                  <Ionicons name="cloud-offline-outline" size={16} color={palette.amber} />
                  <Text style={[styles.riskText, { color: palette.amber }]}>
                    {zohoSnap?.message ||
                      'Zoho Books live feed is not verified yet. Update your permanent refresh token in AI Studio Secrets, then tap Sync.'}
                  </Text>
                </View>
              )}
            </Card>

            <Card palette={palette}>
              <Text style={[styles.company, { color: palette.textPrimary }]}>Monthly Billings Trend</Text>
              <Text style={[styles.nextStep, { color: palette.textMuted, marginBottom: 14 }]}>
                Cached ledger snapshot · syncs with Zoho on live backend
              </Text>
              <NativeMonthlyBars data={data.money.monthlyRevenue} palette={palette} />
            </Card>

            <Card palette={palette}>
              <Text style={[styles.company, { color: palette.textPrimary, marginBottom: 12 }]}>
                Receivables Aging
              </Text>
              <View style={{ gap: 10 }}>
                {data.money.agingBuckets.map((b) => {
                  const pct = Math.max(
                    8,
                    Math.round((b.valueInr / Math.max(1, data.money.receivablesInr)) * 100),
                  );
                  const toneColor =
                    b.tone === 'emerald'
                      ? palette.emerald
                      : b.tone === 'amber'
                        ? palette.amber
                        : b.tone === 'rose'
                          ? palette.rose
                          : palette.cyan;
                  return (
                    <View key={b.label} style={{ gap: 4 }}>
                      <View style={styles.summaryRow}>
                        <Text style={[styles.nextStep, { color: palette.textSecondary }]}>{b.label}</Text>
                        <Text style={[styles.summaryVal, { color: palette.textPrimary }]}>
                          {formatInrCompactMobile(b.valueInr)} · {pct}%
                        </Text>
                      </View>
                      <View style={[styles.agingTrack, { backgroundColor: palette.inset }]}>
                        <View style={[styles.agingFill, { width: `${pct}%`, backgroundColor: toneColor }]} />
                      </View>
                    </View>
                  );
                })}
              </View>
            </Card>
          </>
        )}
      </ScrollView>

      <Modal visible={showNewDeal} animationType="slide" transparent onRequestClose={() => setShowNewDeal(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: palette.surface,
                borderColor: palette.borderStrong,
                paddingBottom: Math.max(24, insets.bottom + 12),
              },
            ]}
          >
            <View style={[styles.grabHandle, { backgroundColor: palette.borderStrong }]} />
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={[styles.company, { color: palette.textPrimary, fontSize: 18 }]}>New Pipeline Deal</Text>

              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Company Name</Text>
              <TextInput
                value={company}
                onChangeText={(t) => {
                  setCompany(t);
                  setFormError(null);
                }}
                placeholder="e.g. Bansal Infra Pvt Ltd"
                placeholderTextColor={palette.textMuted}
                accessibilityLabel="Deal company name"
                style={[styles.input, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary }]}
              />

              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Deal Title</Text>
              <TextInput
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  setFormError(null);
                }}
                placeholder="e.g. Structural Steel Supply Lot C"
                placeholderTextColor={palette.textMuted}
                accessibilityLabel="Deal title"
                style={[styles.input, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary }]}
              />

              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Estimated Value (INR)</Text>
              <TextInput
                value={valueStr}
                onChangeText={setValueStr}
                keyboardType="numeric"
                placeholder="1500000"
                placeholderTextColor={palette.textMuted}
                accessibilityLabel="Deal estimated value in INR"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.inset,
                    borderColor: palette.border,
                    color: palette.textPrimary,
                    fontFamily: MONO_FONT,
                  },
                ]}
              />

              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Next Step</Text>
              <TextInput
                value={nextStep}
                onChangeText={setNextStep}
                placeholder="Share spec sheet & landed quote"
                placeholderTextColor={palette.textMuted}
                accessibilityLabel="Deal next step"
                style={[styles.input, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary }]}
              />

              {formError ? <Text style={[styles.formError, { color: palette.rose }]}>{formError}</Text> : null}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <SecondaryButton
                  label="Cancel"
                  palette={palette}
                  onPress={() => setShowNewDeal(false)}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label="Create Deal"
                  palette={palette}
                  onPress={handleCreateDeal}
                  style={{ flex: 1.4 }}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  addBtn: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  searchBox: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { ...MOBILE_TYPOGRAPHY.body, flex: 1, fontSize: 14, minHeight: 44 },
  clearBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  filterTab: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
  },
  filterText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12.5 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryMeta: { ...MOBILE_TYPOGRAPHY.metadata },
  summaryVal: { ...MOBILE_TYPOGRAPHY.metadata, fontWeight: '700' },
  emptyText: { ...MOBILE_TYPOGRAPHY.stateTitle },
  dealTop: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  company: { ...MOBILE_TYPOGRAPHY.cardTitle },
  dealTitle: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 2 },
  dealValue: { ...MOBILE_TYPOGRAPHY.metricInline },
  dealProb: { ...MOBILE_TYPOGRAPHY.metadata, marginTop: 2 },
  nextStep: { ...MOBILE_TYPOGRAPHY.supporting },
  riskBox: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  riskText: { ...MOBILE_TYPOGRAPHY.stateError, fontSize: 12, flex: 1 },
  dealFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  stageLabel: { ...MOBILE_TYPOGRAPHY.metadata },
  miniBtn: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniBtnText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12.5 },
  wonText: { ...MOBILE_TYPOGRAPHY.metadata, fontWeight: '700' },
  kpiPair: { flexDirection: 'row', gap: 10 },
  moneyBig: { ...MOBILE_TYPOGRAPHY.metricHero, marginTop: 6 },
  moneyMed: { ...MOBILE_TYPOGRAPHY.metricInline, fontSize: 19, marginTop: 6 },
  agingTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  agingFill: { height: '100%', borderRadius: 4 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', justifyContent: 'flex-end' },
  modalSheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  grabHandle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  fieldLabel: { ...MOBILE_TYPOGRAPHY.metadata, marginTop: 12, marginBottom: 6 },
  input: { ...MOBILE_TYPOGRAPHY.body, minHeight: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12 },
  formError: { ...MOBILE_TYPOGRAPHY.stateError, marginTop: 10 },
  zohoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  zohoNum: { ...MOBILE_TYPOGRAPHY.body, fontFamily: MONO_FONT, fontWeight: '700', fontSize: 13 },
  zohoAmt: { ...MOBILE_TYPOGRAPHY.body, fontFamily: MONO_FONT, fontWeight: '700', fontSize: 13 },
});
