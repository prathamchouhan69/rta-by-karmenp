import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KarmIcon } from '../design/KarmIcons';
import {
  triggerImpactHaptic,
  triggerNotificationHaptic,
  triggerSelectionHaptic,
} from '../lib/haptics';
import { verifyPinLocal } from '../lib/mobileLogic';
import { MOBILE_TYPOGRAPHY, MONO_FONT, type AppPalette } from '../theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

export const PinLockScreen: React.FC<{
  expectedHash: string;
  palette: AppPalette;
  onUnlock: () => void;
}> = ({ expectedHash, palette, onUnlock }) => {
  const insets = useSafeAreaInsets();
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntilMs, setLockedUntilMs] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (!lockedUntilMs) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((lockedUntilMs - Date.now()) / 1000));
      setRemainingSec(rem);
      if (rem === 0) {
        setLockedUntilMs(null);
        setFailedAttempts(0);
        setError(null);
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [lockedUntilMs]);

  const handlePress = (key: (typeof KEYS)[number]) => {
    if (!key) return;
    if (lockedUntilMs && Date.now() < lockedUntilMs) {
      triggerNotificationHaptic('warning', 'keypad');
      setError(`Too many attempts. Try again in ${remainingSec}s.`);
      return;
    }
    if (key === 'del') {
      triggerSelectionHaptic('keypad');
      setDigits((prev) => prev.slice(0, -1));
      setError(null);
      return;
    }
    if (digits.length >= 4) return;
    triggerImpactHaptic('soft', 'keypad');
    const next = `${digits}${key}`;
    setDigits(next);
    setError(null);
    if (next.length === 4) {
      if (verifyPinLocal(next, expectedHash)) {
        triggerNotificationHaptic('success', 'keypad');
        setDigits('');
        setFailedAttempts(0);
        setLockedUntilMs(null);
        onUnlock();
      } else {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        triggerNotificationHaptic('error', 'keypad');
        if (nextAttempts >= MAX_ATTEMPTS) {
          setLockedUntilMs(Date.now() + LOCKOUT_MS);
          setError(`Too many attempts. Locked for 30 seconds.`);
        } else {
          const left = MAX_ATTEMPTS - nextAttempts;
          setError(`Incorrect 4-digit PIN (${left} attempt${left === 1 ? '' : 's'} left).`);
        }
        setTimeout(() => setDigits(''), 180);
      }
    }
  };

  return (
    <View
      style={[
        styles.shell,
        {
          backgroundColor: palette.bg,
          paddingTop: Math.max(40, insets.top + 24),
          paddingBottom: Math.max(32, insets.bottom + 16),
          paddingLeft: Math.max(24, insets.left),
          paddingRight: Math.max(24, insets.right),
        },
      ]}
    >
      <View style={styles.top}>
        <View style={[styles.lockCircle, { backgroundColor: palette.cyanSoft, borderColor: palette.cyan }]}>
          <KarmIcon name="lock" size={26} color={palette.cyan} label="Locked" />
        </View>
        <Text style={[styles.eyebrow, { color: palette.cyan, textTransform: 'none' }]}>ṚTA by KARM · Privacy lock</Text>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Enter your <Text style={MOBILE_TYPOGRAPHY.editorialAccent}>PIN</Text>
        </Text>
        <View style={styles.dotsRow}>
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <View
                key={idx}
                style={[
                  styles.dot,
                  {
                    backgroundColor: filled ? palette.cyan : 'transparent',
                    borderColor: error ? palette.rose : filled ? palette.cyan : palette.borderStrong,
                  },
                ]}
              />
            );
          })}
        </View>
        {error ? (
          <Text style={[styles.errorText, { color: palette.rose }]}>{error}</Text>
        ) : (
          <Text style={[styles.hint, { color: palette.textMuted }]}>
            Local privacy PIN stored via Expo SecureStore.
          </Text>
        )}
      </View>

      <View style={styles.pad}>
        {KEYS.map((key, idx) =>
          key === '' ? (
            <View key={`empty-${idx}`} style={styles.keySpacer} />
          ) : (
            <TouchableOpacity
              key={key}
              onPress={() => handlePress(key)}
              accessibilityRole="button"
              accessibilityLabel={key === 'del' ? 'Delete digit' : `Digit ${key}`}
              style={[styles.keyBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              {key === 'del' ? (
                <KarmIcon name="backspace" size={22} color={palette.textPrimary} label="Delete" />
              ) : (
                <Text style={[styles.keyText, { color: palette.textPrimary }]}>{key}</Text>
              )}
            </TouchableOpacity>
          ),
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  shell: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 28 },
  top: { alignItems: 'center', marginTop: 28 },
  lockCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  eyebrow: { ...MOBILE_TYPOGRAPHY.eyebrow },
  title: { ...MOBILE_TYPOGRAPHY.pageTitle, marginTop: 6 },
  dotsRow: { flexDirection: 'row', gap: 18, marginTop: 26 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.8 },
  errorText: { ...MOBILE_TYPOGRAPHY.stateError, marginTop: 16 },
  hint: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 16, textAlign: 'center' },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
    paddingHorizontal: 6,
  },
  keySpacer: { width: '30%', height: 68 },
  keyBtn: {
    width: '30%',
    height: 68,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontFamily: MONO_FONT, fontSize: 24, fontWeight: '700' },
});
