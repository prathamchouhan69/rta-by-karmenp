import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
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
import {
  Card,
  FeedbackBanner,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
} from '../components/SharedUi';

const SAMPLE = `Reviewed Package 4 with Dilip Buildcon procurement team:
- Confirmed Fe500D TMT steel specs and precast kerbstone delivery schedule.
- Risk: Crane mobilization delayed unless retention invoice is cleared by Wednesday.
- Send revised GST-inclusive landed BOQ today by 5 PM.
- Call accounts manager tomorrow morning regarding ₹18.4L retention release.`;

export const MeetingsScreen: React.FC<{
  data: MobileAppData;
  apiBaseUrl: string;
  palette: AppPalette;
  onApproveActions: (
    actions: Array<{ title: string; category: string; dueHint: string }>,
    extraction: MobileMeetingExtraction,
  ) => void;
}> = ({ data, apiBaseUrl, palette, onApproveActions }) => {
  const insets = useSafeAreaInsets();
  const [company, setCompany] = useState('Dilip Buildcon Ltd');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<MobileMeetingExtraction | null>(null);
  const [approvedBanner, setApprovedBanner] = useState<string | null>(null);

  const handleExtract = async () => {
    if (company.trim().length < 2) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setError('Enter an account or company name.');
      return;
    }
    if (notes.trim().length < 12) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setError('Enter at least 12 characters of meeting notes.');
      return;
    }
    setError(null);
    setApprovedBanner(null);
    setLoading(true);
    try {
      const res = await runMobileMeetingExtract(apiBaseUrl, {
        title: `${company.trim()} Review`,
        companyName: company.trim(),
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
      extracted,
    );
    setApprovedBanner(`Approved ${extracted.actions.length} action(s) into Today’s Plan & History.`);
    setExtracted(null);
    setNotes('');
  };

  const confirmDiscard = () => {
    Alert.alert('Discard Extraction?', 'Remove these extracted decisions and actions without saving?', [
      { text: 'Keep Reviewing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setExtracted(null);
        },
      },
    ]);
  };

  const handleShareDraft = async (draft: string) => {
    try {
      await Share.share({ message: draft });
    } catch {
      /* ignore cancel */
    }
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
          paddingHorizontal: 16,
          paddingBottom: 32,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader
          eyebrow="Meetings & Action Studio"
          eyebrowTone="violet"
          titlePrefix="Action"
          titleAccent="Extractor"
          palette={palette}
          right={
            <TouchableOpacity
              activeOpacity={0.72}
              onPress={() => {
                void Haptics.selectionAsync();
                setNotes(SAMPLE);
                setError(null);
              }}
              accessibilityRole="button"
              accessibilityLabel="Load sample meeting notes"
              style={[styles.sampleBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Text style={[styles.sampleText, { color: palette.cyan }]}>Sample</Text>
            </TouchableOpacity>
          }
        />

        <FeedbackBanner
          message={approvedBanner}
          tone="success"
          palette={palette}
          onDismiss={() => setApprovedBanner(null)}
        />

        <Card palette={palette}>
          <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Account / Company</Text>
          <TextInput
            value={company}
            onChangeText={(t) => {
              setCompany(t);
              if (error) setError(null);
            }}
            placeholder="Client or partner name"
            placeholderTextColor={palette.textMuted}
            accessibilityLabel="Meeting account or company name"
            style={[
              styles.singleInput,
              { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: palette.textMuted, marginTop: 12 }]}>Meeting Notes</Text>
          <TextInput
            value={notes}
            onChangeText={(t) => {
              setNotes(t);
              if (error) setError(null);
            }}
            placeholder="Paste decisions, blockers, and next steps…"
            placeholderTextColor={palette.textMuted}
            multiline
            accessibilityLabel="Meeting notes"
            style={[
              styles.notesInput,
              {
                backgroundColor: palette.inset,
                borderColor: error ? palette.rose : palette.border,
                color: palette.textPrimary,
              },
            ]}
          />
          {error ? <Text style={[styles.errorText, { color: palette.rose }]}>{error}</Text> : null}

          <PrimaryButton
            label="Extract Decisions & Actions"
            icon="sparkles"
            loading={loading}
            palette={palette}
            onPress={() => void handleExtract()}
            style={{ marginTop: 14 }}
          />
        </Card>

        {extracted ? (
          <Card palette={palette} accentBorder="amber" style={{ gap: 10 }}>
            <Text style={[styles.metaLabel, { color: palette.amber }]}>
              Human Approval Gate · {extracted.sourceMode === 'gemini' ? 'Live AI' : 'Offline parser'}
            </Text>
            <Text style={[styles.summary, { color: palette.textPrimary }]}>{extracted.summary}</Text>

            {extracted.decisions.length > 0 ? (
              <View style={{ gap: 4 }}>
                <Text style={[styles.metaLabel, { color: palette.emerald }]}>Decisions</Text>
                {extracted.decisions.map((d) => (
                  <Text key={d} style={[styles.bullet, { color: palette.textSecondary }]}>• {d}</Text>
                ))}
              </View>
            ) : null}

            {extracted.risks.length > 0 ? (
              <View style={{ gap: 4 }}>
                <Text style={[styles.metaLabel, { color: palette.rose }]}>Risks &amp; Blockers</Text>
                {extracted.risks.map((r) => (
                  <Text key={r} style={[styles.bullet, { color: palette.amber }]}>! {r}</Text>
                ))}
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <Text style={[styles.metaLabel, { color: palette.cyan }]}>Proposed Actions</Text>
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
            </View>

            {extracted.followUpDraft ? (
              <View style={[styles.draftBox, { backgroundColor: palette.inset, borderColor: palette.border }]}>
                <Text style={[styles.metaLabel, { color: palette.textMuted, marginBottom: 4 }]}>
                  Follow-up Email Draft
                </Text>
                <Text style={[styles.bullet, { color: palette.textSecondary }]}>{extracted.followUpDraft}</Text>
                <SecondaryButton
                  label="Share Draft"
                  icon="share-outline"
                  palette={palette}
                  onPress={() => void handleShareDraft(extracted.followUpDraft)}
                  style={{ marginTop: 10 }}
                />
              </View>
            ) : null}

            <View style={styles.gateActions}>
              <SecondaryButton
                label="Discard"
                destructive
                palette={palette}
                onPress={confirmDiscard}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="Approve & Add"
                palette={palette}
                onPress={handleApprove}
                style={{ flex: 1.5 }}
              />
            </View>
          </Card>
        ) : null}

        {data.meetingHistory.length > 0 ? (
          <Card palette={palette} style={{ gap: 10 }}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Recent Meetings</Text>
            {data.meetingHistory.slice(0, 6).map((m, idx) => (
              <View
                key={m.id ?? `hist-${idx}`}
                style={[styles.histRow, { borderBottomColor: palette.border }]}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.actionTitle, { color: palette.textPrimary }]}>
                      {m.companyName || m.title || 'Client Meeting'}
                    </Text>
                    <Text style={[styles.bullet, { color: palette.textSecondary, marginTop: 2 }]}>{m.summary}</Text>
                    <Text style={[styles.actionMeta, { color: palette.textMuted }]}>
                      {m.actions.length} action(s) · {m.decisions.length} decision(s)
                    </Text>
                  </View>
                  {m.followUpDraft ? (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => void handleShareDraft(m.followUpDraft)}
                      accessibilityRole="button"
                      accessibilityLabel={`Share recap for ${m.companyName || 'meeting'}`}
                      style={[styles.shareMiniBtn, { backgroundColor: palette.inset, borderColor: palette.border }]}
                    >
                      <Ionicons name="share-outline" size={17} color={palette.cyan} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  sampleBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  sampleText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12.5 },
  fieldLabel: { ...MOBILE_TYPOGRAPHY.metadata, marginBottom: 6 },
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
  metaLabel: { ...MOBILE_TYPOGRAPHY.metadata },
  summary: { ...MOBILE_TYPOGRAPHY.body, fontSize: 14, lineHeight: 21 },
  bullet: { ...MOBILE_TYPOGRAPHY.supporting, lineHeight: 19 },
  actionRow: { flexDirection: 'row', gap: 10, borderRadius: 12, borderWidth: 1, padding: 12 },
  actionTitle: { ...MOBILE_TYPOGRAPHY.cardTitle, fontSize: 13.5, lineHeight: 19 },
  actionMeta: { ...MOBILE_TYPOGRAPHY.metadata, marginTop: 3 },
  draftBox: { borderRadius: 12, borderWidth: 1, padding: 12 },
  gateActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  sectionTitle: { ...MOBILE_TYPOGRAPHY.sectionTitle },
  histRow: { borderBottomWidth: 1, paddingBottom: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shareMiniBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
