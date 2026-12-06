import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { MOBILE_TYPOGRAPHY, type AppPalette } from '../theme';
import {
  runMobileMeetingExtract,
  type MobileAppData,
  type MobileMeetingExtraction,
} from '../data/mobileStore';

const SAMPLE = `Reviewed Package 4 with Dilip Buildcon procurement team:
- Confirmed Fe500D TMT steel specs and precast kerbstone delivery schedule.
- Risk: Crane mobilization delayed unless retention invoice is cleared by Wednesday.
- Send revised GST-inclusive landed BOQ today by 5 PM.
- Call accounts manager tomorrow morning regarding ₹18.4L retention release.`;

export const MeetingsScreen: React.FC<{
  data: MobileAppData;
  apiBaseUrl: string;
  palette: AppPalette;
  onApproveActions: (actions: Array<{ title: string; category: string; dueHint: string }>) => void;
}> = ({ data, apiBaseUrl, palette, onApproveActions }) => {
  const insets = useSafeAreaInsets();
  const [company, setCompany] = useState('Dilip Buildcon Ltd');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<MobileMeetingExtraction | null>(null);
  const [approvedBanner, setApprovedBanner] = useState<string | null>(null);

  const handleExtract = async () => {
    if (notes.trim().length < 12) {
      setError('Enter at least 12 characters of meeting notes.');
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setError(null);
    setApprovedBanner(null);
    setLoading(true);
    try {
      const res = await runMobileMeetingExtract(apiBaseUrl, {
        title: `${company || 'Client'} Review`,
        companyName: company,
        rawNotes: notes.trim(),
        operatorName: data.operatorName,
      });
      setExtracted(res);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = () => {
    if (!extracted) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onApproveActions(
      extracted.actions.map((a) => ({ title: a.title, category: a.category, dueHint: a.dueHint })),
    );
    setApprovedBanner(`Approved ${extracted.actions.length} action(s) into Today’s Plan.`);
    setExtracted(null);
    setNotes('');
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{
        paddingTop: Math.max(16, insets.top + 8),
        paddingHorizontal: 16,
        paddingBottom: 32,
        gap: 14,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: palette.violet }]}>MEETINGS &amp; AI STUDIO</Text>
          <Text style={[styles.title, { color: palette.textPrimary }]}>
            Action <Text style={MOBILE_TYPOGRAPHY.editorialAccent}>Extractor</Text>
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            void Haptics.selectionAsync();
            setNotes(SAMPLE);
            setError(null);
          }}
          style={[styles.sampleBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.sampleText, { color: palette.cyan }]}>Load Sample</Text>
        </TouchableOpacity>
      </View>

      {approvedBanner ? (
        <View style={[styles.banner, { backgroundColor: palette.cyanSoft, borderColor: palette.cyan }]}>
          <Ionicons name="checkmark-circle" size={16} color={palette.cyan} />
          <Text style={[styles.bannerText, { color: palette.textPrimary }]}>{approvedBanner}</Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>ACCOUNT / COMPANY</Text>
        <TextInput
          value={company}
          onChangeText={setCompany}
          placeholder="Client or partner name"
          placeholderTextColor={palette.textMuted}
          style={[
            styles.singleInput,
            { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary },
          ]}
        />

        <Text style={[styles.fieldLabel, { color: palette.textMuted, marginTop: 12 }]}>MEETING NOTES</Text>
        <TextInput
          value={notes}
          onChangeText={(t) => {
            setNotes(t);
            if (error) setError(null);
          }}
          placeholder="Paste decisions, blockers, and next steps…"
          placeholderTextColor={palette.textMuted}
          multiline
          style={[
            styles.notesInput,
            { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary },
          ]}
        />
        {error ? <Text style={[styles.errorText, { color: palette.rose }]}>{error}</Text> : null}

        <TouchableOpacity
          onPress={() => void handleExtract()}
          disabled={loading}
          style={[styles.primaryBtn, { backgroundColor: palette.cyan, opacity: loading ? 0.6 : 1 }]}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#041016" />
          ) : (
            <>
              <Ionicons name="sparkles" size={16} color="#041016" />
              <Text style={styles.primaryBtnText}>Extract Decisions &amp; Actions</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {extracted ? (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.amber }]}>
          <Text style={[styles.eyebrow, { color: palette.amber }]}>HUMAN APPROVAL GATE</Text>
          <Text style={[styles.summary, { color: palette.textPrimary }]}>{extracted.summary}</Text>

          {extracted.actions.map((act) => (
            <View
              key={act.id}
              style={[styles.actionRow, { backgroundColor: palette.inset, borderColor: palette.border }]}
            >
              <Ionicons name="checkbox-outline" size={16} color={palette.cyan} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.actionTitle, { color: palette.textPrimary }]}>{act.title}</Text>
                <Text style={[styles.actionMeta, { color: palette.textMuted }]}>
                  {act.category} · Due {act.dueHint}
                </Text>
              </View>
            </View>
          ))}

          <View style={styles.gateActions}>
            <TouchableOpacity
              onPress={() => setExtracted(null)}
              style={[styles.discardBtn, { borderColor: palette.borderStrong }]}
            >
              <Text style={[styles.discardText, { color: palette.textSecondary }]}>Discard</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleApprove}
              style={[styles.approveBtn, { backgroundColor: palette.cyan }]}
            >
              <Text style={styles.primaryBtnText}>Approve &amp; Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  eyebrow: { ...MOBILE_TYPOGRAPHY.eyebrow },
  title: { ...MOBILE_TYPOGRAPHY.pageTitle, marginTop: 3 },
  sampleBtn: { minHeight: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  sampleText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12.5 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1, padding: 12 },
  bannerText: { ...MOBILE_TYPOGRAPHY.supporting, fontWeight: '600', flex: 1 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  fieldLabel: { ...MOBILE_TYPOGRAPHY.eyebrow, marginBottom: 6 },
  singleInput: { ...MOBILE_TYPOGRAPHY.body, minHeight: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12 },
  notesInput: {
    ...MOBILE_TYPOGRAPHY.body,
    minHeight: 120,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    textAlignVertical: 'top',
  },
  errorText: { ...MOBILE_TYPOGRAPHY.stateError, marginTop: 8 },
  primaryBtn: {
    marginTop: 14,
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { ...MOBILE_TYPOGRAPHY.cta, color: '#041016' },
  summary: { ...MOBILE_TYPOGRAPHY.body, fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 10 },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  actionTitle: { ...MOBILE_TYPOGRAPHY.cardTitle, fontSize: 13.5, lineHeight: 19 },
  actionMeta: { ...MOBILE_TYPOGRAPHY.metadata, marginTop: 3 },
  gateActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  discardBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discardText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 13.5, fontWeight: '600' },
  approveBtn: { flex: 1.5, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
