import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
  loadFluxAudit,
  loadFluxBriefing,
  loadFluxSchemes,
  runFluxFuelTool,
  runFluxGstinCheck,
  runMobileExecutiveQa,
  type MobileAppData,
  type MobileAuditRow,
  type MobileBriefing,
  type MobileQaResult,
  type MobileSchemeItem,
} from '../data/mobileStore';
import { Card, PrimaryButton, ScreenHeader, SecondaryButton, SegmentBar } from '../components/SharedUi';

const PROMPTS = [
  'Which Zoho invoices are overdue right now?',
  'Draft a polite GST payment reminder in Hinglish',
  'Summarize cashflow & open vendor bills',
  'Compare 20mm aggregate supplier rates in Bhopal',
];

export const FluxAiScreen: React.FC<{
  data: MobileAppData;
  apiBaseUrl: string;
  palette: AppPalette;
}> = ({ data, apiBaseUrl, palette }) => {
  const insets = useSafeAreaInsets();
  const [subTab, setSubTab] = useState<'qa' | 'tools' | 'briefing'>('qa');

  // Q&A state
  const [question, setQuestion] = useState('');
  const [loadingQa, setLoadingQa] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [qaResult, setQaResult] = useState<MobileQaResult | null>(null);

  // Ops tools state
  const [gstin, setGstin] = useState('23AABCK1234F1Z5');
  const [gstinError, setGstinError] = useState<string | null>(null);
  const [gstinOut, setGstinOut] = useState<Awaited<ReturnType<typeof runFluxGstinCheck>> | null>(null);
  const [gstinBusy, setGstinBusy] = useState(false);

  const [distanceKm, setDistanceKm] = useState('420');
  const [mileage, setMileage] = useState('4');
  const [dieselPrice, setDieselPrice] = useState('95');
  const [toll, setToll] = useState('1200');
  const [driver, setDriver] = useState('1800');
  const [revenue, setRevenue] = useState('22000');
  const [fuelError, setFuelError] = useState<string | null>(null);
  const [fuelOut, setFuelOut] = useState<Awaited<ReturnType<typeof runFluxFuelTool>> | null>(null);
  const [fuelBusy, setFuelBusy] = useState(false);

  const [schemes, setSchemes] = useState<MobileSchemeItem[]>([]);
  const [schemesSource, setSchemesSource] = useState<'live' | 'local'>('local');
  const [loadingSchemes, setLoadingSchemes] = useState(false);

  // Briefing & audit state
  const [briefing, setBriefing] = useState<MobileBriefing | null>(null);
  const [auditRows, setAuditRows] = useState<MobileAuditRow[]>([]);
  const [auditVerified, setAuditVerified] = useState(true);
  const [auditSource, setAuditSource] = useState<'live' | 'local'>('local');
  const [loadingBrief, setLoadingBrief] = useState(false);

  // Reset cached live data when user switches backend server URL
  useEffect(() => {
    setBriefing(null);
    setSchemes([]);
    setAuditRows([]);
  }, [apiBaseUrl]);

  useEffect(() => {
    if (subTab === 'tools' && schemes.length === 0) {
      setLoadingSchemes(true);
      void loadFluxSchemes(apiBaseUrl)
        .then((res) => {
          setSchemes(res.schemes);
          setSchemesSource(res.source);
        })
        .finally(() => setLoadingSchemes(false));
    }
    if (subTab === 'briefing' && !briefing) {
      void refreshBriefingAndAudit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, apiBaseUrl]);

  const refreshBriefingAndAudit = async () => {
    setLoadingBrief(true);
    try {
      const [b, a] = await Promise.all([
        loadFluxBriefing(apiBaseUrl, data),
        loadFluxAudit(apiBaseUrl),
      ]);
      setBriefing(b);
      setAuditRows(a.rows);
      setAuditVerified(a.verified);
      setAuditSource(a.source);
    } finally {
      setLoadingBrief(false);
    }
  };

  const handleAsk = async (preset?: string) => {
    const q = (preset ?? question).trim();
    if (q.length < 3) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setQaError('Enter at least 3 characters to query Flux AI.');
      return;
    }
    setQaError(null);
    setLoadingQa(true);
    try {
      const qa = await runMobileExecutiveQa(apiBaseUrl, q, data);
      setQaResult(qa);
      if (!preset) setQuestion('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setLoadingQa(false);
    }
  };

  const handleCheckGstin = async () => {
    const clean = gstin.trim();
    if (clean.length < 15) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setGstinError('Enter a full 15-character GSTIN (e.g. 23AABCK1234F1Z5).');
      return;
    }
    setGstinError(null);
    setGstinBusy(true);
    try {
      const res = await runFluxGstinCheck(apiBaseUrl, clean);
      setGstinOut(res);
      void Haptics.notificationAsync(
        res.validFormat ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
      );
    } finally {
      setGstinBusy(false);
    }
  };

  const handleCalcFuel = async () => {
    const d = Number(distanceKm);
    const m = Number(mileage);
    const p = Number(dieselPrice);
    if (!Number.isFinite(d) || d <= 0 || !Number.isFinite(m) || m <= 0 || !Number.isFinite(p) || p <= 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setFuelError('Enter positive numbers for distance, mileage, and diesel price.');
      return;
    }
    setFuelError(null);
    setFuelBusy(true);
    try {
      const res = await runFluxFuelTool(apiBaseUrl, {
        distanceKm: d,
        mileageKmPerL: m,
        dieselPriceInr: p,
        tollInr: Number(toll) || 0,
        driverInr: Number(driver) || 0,
        freightRevenueInr: Number(revenue) || 0,
      });
      setFuelOut(res);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setFuelBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          paddingTop: Math.max(16, insets.top + 8),
          paddingHorizontal: 16,
          paddingBottom: 32,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader
          eyebrow="Flux Intelligence · Live & Offline"
          eyebrowTone="violet"
          titlePrefix="Flux"
          titleAccent="Command Hub"
          subtitle="Executive Q&A, GSTIN & fuel calculators, schemes, and audit trail."
          palette={palette}
        />

        <SegmentBar
          options={[
            { key: 'qa', label: 'Ask Flux' },
            { key: 'tools', label: 'Ops Tools' },
            { key: 'briefing', label: 'Briefing' },
          ]}
          value={subTab}
          onChange={setSubTab}
          palette={palette}
          accent="violet"
        />

        {subTab === 'qa' ? (
          <>
            <Card palette={palette}>
              <TextInput
                value={question}
                onChangeText={(t) => {
                  setQuestion(t);
                  if (qaError) setQaError(null);
                }}
                placeholder="Ask about pipeline, revenue forecast, or risks…"
                placeholderTextColor={palette.textMuted}
                multiline
                accessibilityLabel="Flux AI question"
                style={[
                  styles.textArea,
                  { backgroundColor: palette.inset, borderColor: qaError ? palette.rose : palette.border, color: palette.textPrimary },
                ]}
              />
              {qaError ? <Text style={[styles.errorText, { color: palette.rose }]}>{qaError}</Text> : null}
              <PrimaryButton
                label="Analyze with Flux"
                icon="sparkles"
                loading={loadingQa}
                palette={palette}
                onPress={() => void handleAsk()}
                style={{ marginTop: 12 }}
              />
              <View style={styles.chipsWrap}>
                {PROMPTS.map((p) => (
                  <TouchableOpacity
                    key={p}
                    activeOpacity={0.72}
                    onPress={() => void handleAsk(p)}
                    disabled={loadingQa}
                    accessibilityRole="button"
                    accessibilityLabel={`Ask: ${p}`}
                    style={[styles.promptChip, { backgroundColor: palette.inset, borderColor: palette.border }]}
                  >
                    <Text style={[styles.promptChipText, { color: palette.textSecondary }]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Card>

            {qaResult ? (
              <Card palette={palette} accentBorder="cyan">
                <View style={styles.rowBetween}>
                  <Text style={[styles.metaLabel, { color: palette.cyan }]}>
                    {qaResult.sourceMode === 'gemini' ? 'Live Gemini Grounded' : 'Offline Analytics'}
                  </Text>
                  <Text style={[styles.metaLabel, { color: palette.violet }]}>
                    {qaResult.confidenceScore}% conf
                  </Text>
                </View>
                <Text style={[styles.bodyText, { color: palette.textPrimary, marginTop: 8 }]}>
                  {qaResult.answer}
                </Text>
                {qaResult.citations.length > 0 ? (
                  <Text style={[styles.citeLine, { color: palette.textMuted }]}>
                    Sources: {qaResult.citations.join(' · ')}
                  </Text>
                ) : null}
                {qaResult.recommendedActions.length > 0 ? (
                  <View style={{ marginTop: 12, gap: 6 }}>
                    <Text style={[styles.metaLabel, { color: palette.textMuted }]}>Recommended next steps</Text>
                    {qaResult.recommendedActions.map((act) => (
                      <View key={act} style={styles.recRow}>
                        <Ionicons name="checkmark-circle" size={15} color={palette.cyan} style={{ marginTop: 2 }} />
                        <Text style={[styles.recText, { color: palette.textSecondary }]}>{act}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {qaResult.unknowns.length > 0 ? (
                  <Text style={[styles.noteText, { color: palette.textMuted }]}>
                    Note: {qaResult.unknowns.join(' ')}
                  </Text>
                ) : null}
              </Card>
            ) : null}
          </>
        ) : null}

        {subTab === 'tools' ? (
          <>
            <Card palette={palette} style={{ gap: 10 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>GSTIN Lookup</Text>
              <TextInput
                value={gstin}
                onChangeText={(t) => {
                  setGstin(t);
                  if (gstinError) setGstinError(null);
                }}
                autoCapitalize="characters"
                maxLength={15}
                placeholder="23AABCK1234F1Z5"
                placeholderTextColor={palette.textMuted}
                accessibilityLabel="GSTIN number"
                style={[
                  styles.singleInput,
                  {
                    backgroundColor: palette.inset,
                    borderColor: gstinError ? palette.rose : palette.border,
                    color: palette.textPrimary,
                    fontFamily: MONO_FONT,
                  },
                ]}
              />
              {gstinError ? <Text style={[styles.errorText, { color: palette.rose }]}>{gstinError}</Text> : null}
              <PrimaryButton
                label="Verify GSTIN"
                icon="shield-checkmark-outline"
                loading={gstinBusy}
                palette={palette}
                onPress={() => void handleCheckGstin()}
              />
              {gstinOut ? (
                <View style={[styles.resultBox, { backgroundColor: palette.inset, borderColor: gstinOut.validFormat ? palette.emerald : palette.rose }]}>
                  <Text style={[styles.metaLabel, { color: gstinOut.validFormat ? palette.emerald : palette.rose }]}>
                    {gstinOut.validFormat ? `Valid · ${gstinOut.stateName}` : 'Invalid format'} · {gstinOut.source}
                  </Text>
                  <Text style={[styles.noteText, { color: palette.textSecondary, marginTop: 4 }]}>
                    {gstinOut.message}
                  </Text>
                </View>
              ) : null}
            </Card>

            <Card palette={palette} style={{ gap: 10 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Fuel &amp; Trip Margin</Text>
              <View style={styles.gridTwo}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Distance (km)</Text>
                  <TextInput value={distanceKm} onChangeText={setDistanceKm} keyboardType="numeric" accessibilityLabel="Distance in km" style={[styles.singleInput, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary, fontFamily: MONO_FONT }]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Mileage (km/L)</Text>
                  <TextInput value={mileage} onChangeText={setMileage} keyboardType="numeric" accessibilityLabel="Mileage km per litre" style={[styles.singleInput, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary, fontFamily: MONO_FONT }]} />
                </View>
              </View>
              <View style={styles.gridTwo}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Diesel ₹/L</Text>
                  <TextInput value={dieselPrice} onChangeText={setDieselPrice} keyboardType="numeric" accessibilityLabel="Diesel price per litre" style={[styles.singleInput, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary, fontFamily: MONO_FONT }]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Freight Rev (₹)</Text>
                  <TextInput value={revenue} onChangeText={setRevenue} keyboardType="numeric" accessibilityLabel="Freight revenue in INR" style={[styles.singleInput, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary, fontFamily: MONO_FONT }]} />
                </View>
              </View>
              <View style={styles.gridTwo}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Toll (₹)</Text>
                  <TextInput value={toll} onChangeText={setToll} keyboardType="numeric" accessibilityLabel="Toll charges in INR" style={[styles.singleInput, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary, fontFamily: MONO_FONT }]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Driver (₹)</Text>
                  <TextInput value={driver} onChangeText={setDriver} keyboardType="numeric" accessibilityLabel="Driver allowance in INR" style={[styles.singleInput, { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary, fontFamily: MONO_FONT }]} />
                </View>
              </View>
              {fuelError ? <Text style={[styles.errorText, { color: palette.rose }]}>{fuelError}</Text> : null}
              <PrimaryButton
                label="Calculate Trip Margin"
                icon="calculator-outline"
                loading={fuelBusy}
                palette={palette}
                onPress={() => void handleCalcFuel()}
              />
              {fuelOut ? (
                <View style={[styles.resultBox, { backgroundColor: palette.inset, borderColor: fuelOut.netMarginInr >= 0 ? palette.emerald : palette.rose }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bodyText, { color: palette.textPrimary, fontWeight: '700' }]}>
                      Net Margin: {formatInrCompactMobile(fuelOut.netMarginInr)}
                    </Text>
                    <Text style={[styles.metaLabel, { color: fuelOut.netMarginInr >= 0 ? palette.emerald : palette.rose }]}>
                      {fuelOut.marginPct}%
                    </Text>
                  </View>
                  <Text style={[styles.citeLine, { color: palette.textMuted }]}>
                    {fuelOut.litresNeeded} L diesel · Cost {formatInrCompactMobile(fuelOut.totalTripCostInr)} · ₹{fuelOut.costPerKmInr}/km
                  </Text>
                </View>
              ) : null}
            </Card>

            <Card palette={palette} style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>MSME Schemes</Text>
                {loadingSchemes ? (
                  <ActivityIndicator size="small" color={palette.violet} />
                ) : (
                  <Text style={[styles.metaLabel, { color: palette.textMuted }]}>{schemesSource}</Text>
                )}
              </View>
              {schemes.map((s) => (
                <View key={s.id} style={[styles.schemeRow, { backgroundColor: palette.inset, borderColor: palette.border }]}>
                  <Text style={[styles.metaLabel, { color: palette.violet }]}>{s.category}</Text>
                  <Text style={[styles.bodyText, { color: palette.textPrimary, fontWeight: '700', marginTop: 2 }]}>{s.name}</Text>
                  <Text style={[styles.noteText, { color: palette.textSecondary, marginTop: 2 }]}>{s.benefit}</Text>
                </View>
              ))}
            </Card>
          </>
        ) : null}

        {subTab === 'briefing' ? (
          <>
            <Card palette={palette} style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Daily Briefing</Text>
                {loadingBrief ? (
                  <ActivityIndicator size="small" color={palette.cyan} />
                ) : (
                  <Text style={[styles.metaLabel, { color: palette.cyan }]}>{briefing?.sourceMode ?? 'ready'}</Text>
                )}
              </View>
              {briefing ? (
                <>
                  <Text style={[styles.bodyText, { color: palette.textPrimary, fontWeight: '600' }]}>
                    {briefing.headline}
                  </Text>
                  {briefing.highlights.map((h) => (
                    <Text key={h} style={[styles.noteText, { color: palette.textSecondary }]}>• {h}</Text>
                  ))}
                  {briefing.risks.map((r) => (
                    <Text key={r} style={[styles.noteText, { color: palette.amber }]}>! {r}</Text>
                  ))}
                </>
              ) : null}
              <SecondaryButton
                label={loadingBrief ? 'Refreshing…' : 'Refresh Briefing & Audit'}
                icon="refresh-outline"
                disabled={loadingBrief}
                palette={palette}
                onPress={() => void refreshBriefingAndAudit()}
              />
            </Card>

            <Card palette={palette} style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Audit Trail</Text>
                <Text style={[styles.metaLabel, { color: auditVerified ? palette.emerald : palette.rose }]}>
                  {auditVerified ? 'Verified' : 'Check chain'} · {auditSource}
                </Text>
              </View>
              {auditRows.map((row) => (
                <View key={row.id} style={[styles.auditRow, { borderBottomColor: palette.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.auditAction, { color: palette.textPrimary }]}>{row.action}</Text>
                    <Text style={[styles.metaLabel, { color: palette.textMuted }]}>
                      {row.actor} · {row.hashShort} · {new Date(row.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  cardTitle: { ...MOBILE_TYPOGRAPHY.sectionTitle },
  textArea: {
    ...MOBILE_TYPOGRAPHY.body,
    minHeight: 84,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    textAlignVertical: 'top',
  },
  singleInput: {
    ...MOBILE_TYPOGRAPHY.body,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  errorText: { ...MOBILE_TYPOGRAPHY.stateError, marginTop: 4 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  promptChip: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  promptChipText: { ...MOBILE_TYPOGRAPHY.supporting },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  metaLabel: { ...MOBILE_TYPOGRAPHY.metadata },
  bodyText: { ...MOBILE_TYPOGRAPHY.body },
  citeLine: { ...MOBILE_TYPOGRAPHY.metadata, marginTop: 8, lineHeight: 16 },
  recRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  recText: { ...MOBILE_TYPOGRAPHY.body, fontSize: 13.5, lineHeight: 20, flex: 1 },
  noteText: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 6 },
  fieldLabel: { ...MOBILE_TYPOGRAPHY.metadata, marginBottom: 4 },
  gridTwo: { flexDirection: 'row', gap: 10 },
  resultBox: { borderRadius: 12, borderWidth: 1, padding: 12 },
  schemeRow: { borderRadius: 12, borderWidth: 1, padding: 12 },
  auditRow: { borderBottomWidth: 1, paddingVertical: 8 },
  auditAction: { ...MOBILE_TYPOGRAPHY.metadata, fontSize: 11.5 },
});
