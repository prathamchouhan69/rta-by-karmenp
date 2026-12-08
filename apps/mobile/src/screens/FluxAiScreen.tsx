import React, { useState } from 'react';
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
import { MOBILE_TYPOGRAPHY, MONO_FONT, type AppPalette } from '../theme';
import { runMobileExecutiveQa, type MobileAppData, type MobileQaResult } from '../data/mobileStore';

const PROMPTS = [
  'What is our 90-day revenue forecast?',
  'Which deals are stalling right now?',
  'How are we pacing against monthly targets?',
];

export const FluxAiScreen: React.FC<{
  data: MobileAppData;
  apiBaseUrl: string;
  palette: AppPalette;
}> = ({ data, apiBaseUrl, palette }) => {
  const insets = useSafeAreaInsets();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MobileQaResult | null>(null);

  const handleAsk = async (preset?: string) => {
    const q = (preset ?? question).trim();
    if (q.length < 3) {
      setError('Enter at least 3 characters to query Flux AI.');
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setError(null);
    setLoading(true);
    try {
      const qa = await runMobileExecutiveQa(apiBaseUrl, q, data);
      setResult(qa);
      if (!preset) setQuestion('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setLoading(false);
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
      >
        <View>
          <Text style={[styles.eyebrow, { color: palette.violet }]}>FLUX INTELLIGENCE · SERVER-SIDE GEMINI</Text>
          <Text style={[styles.title, { color: palette.textPrimary }]}>
            Ask Flux <Text style={MOBILE_TYPOGRAPHY.editorialAccent}>Executive Q&amp;A</Text>
          </Text>
          <Text style={[styles.sub, { color: palette.textMuted }]}>
            Grounded answers with source citations, confidence level, and explicit unknown disclosures.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <TextInput
            value={question}
            onChangeText={(t) => {
              setQuestion(t);
              if (error) setError(null);
            }}
            placeholder="Ask about pipeline, revenue forecast, or risks…"
            placeholderTextColor={palette.textMuted}
            multiline
            style={[
              styles.input,
              { backgroundColor: palette.inset, borderColor: palette.border, color: palette.textPrimary },
            ]}
          />
          {error ? <Text style={[styles.errorText, { color: palette.rose }]}>{error}</Text> : null}
          <TouchableOpacity
            onPress={() => void handleAsk()}
            disabled={loading}
            accessibilityRole="button"
            style={[styles.askBtn, { backgroundColor: palette.cyan, opacity: loading ? 0.6 : 1 }]}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#041016" />
            ) : (
              <>
                <Ionicons name="sparkles" size={16} color="#041016" />
                <Text style={styles.askBtnText}>Analyze with Flux</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.chipsWrap}>
            {PROMPTS.map((p) => (
              <TouchableOpacity
                key={p}
                onPress={() => void handleAsk(p)}
                disabled={loading}
                style={[styles.promptChip, { backgroundColor: palette.inset, borderColor: palette.border }]}
              >
                <Text style={[styles.promptChipText, { color: palette.textSecondary }]}>{p}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {result ? (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.cyan }]}>
            <View style={styles.resultHead}>
              <Text style={[styles.resultBadge, { color: palette.cyan }]}>
                {result.sourceMode === 'gemini' ? 'GEMINI 4 GROUNDED' : 'OFFLINE ANALYTICS'}
              </Text>
              <Text style={[styles.resultConf, { color: palette.violet }]}>{result.confidenceScore}% conf</Text>
            </View>
            <Text style={[styles.answerText, { color: palette.textPrimary }]}>{result.answer}</Text>

            {result.citations.length > 0 ? (
              <View style={styles.citeWrap}>
                {result.citations.map((c) => (
                  <View key={c} style={[styles.citePill, { backgroundColor: palette.inset, borderColor: palette.border }]}>
                    <Text style={[styles.citeText, { color: palette.textSecondary }]}>{c}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {result.recommendedActions.length > 0 ? (
              <View style={{ marginTop: 12, gap: 6 }}>
                <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>RECOMMENDED NEXT STEPS</Text>
                {result.recommendedActions.map((act) => (
                  <View key={act} style={styles.recRow}>
                    <Ionicons name="checkmark-circle" size={15} color={palette.cyan} style={{ marginTop: 2 }} />
                    <Text style={[styles.recText, { color: palette.textSecondary }]}>{act}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {result.unknowns.length > 0 ? (
              <Text style={[styles.unknownText, { color: palette.textMuted }]}>
                Transparency: {result.unknowns.join(' ')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  eyebrow: { ...MOBILE_TYPOGRAPHY.eyebrow },
  title: { ...MOBILE_TYPOGRAPHY.pageTitle, marginTop: 3 },
  sub: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 4 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  input: {
    ...MOBILE_TYPOGRAPHY.body,
    minHeight: 84,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    textAlignVertical: 'top',
  },
  errorText: { ...MOBILE_TYPOGRAPHY.stateError, marginTop: 8 },
  askBtn: {
    marginTop: 12,
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  askBtnText: { ...MOBILE_TYPOGRAPHY.cta, color: '#041016' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  promptChip: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  promptChipText: { ...MOBILE_TYPOGRAPHY.supporting },
  resultHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  resultBadge: { ...MOBILE_TYPOGRAPHY.eyebrow },
  resultConf: { ...MOBILE_TYPOGRAPHY.metadata, fontWeight: '700' },
  answerText: { ...MOBILE_TYPOGRAPHY.body },
  citeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  citePill: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 4 },
  citeText: { ...MOBILE_TYPOGRAPHY.metadata, fontFamily: MONO_FONT },
  sectionLabel: { ...MOBILE_TYPOGRAPHY.eyebrow },
  recRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  recText: { ...MOBILE_TYPOGRAPHY.body, fontSize: 13.5, lineHeight: 20, flex: 1 },
  unknownText: { ...MOBILE_TYPOGRAPHY.supporting, fontSize: 12, lineHeight: 17, marginTop: 12 },
});
