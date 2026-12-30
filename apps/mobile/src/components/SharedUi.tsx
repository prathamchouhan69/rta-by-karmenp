import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { KarmIcon, IONICON_TO_KARM, type KarmIconName } from '../design/KarmIcons';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../lib/haptics';
import { MOBILE_TYPOGRAPHY, MONO_FONT, type AppPalette } from '../theme';

export const ScreenHeader: React.FC<{
  eyebrow: string;
  titlePrefix: string;
  titleAccent: string;
  subtitle?: string;
  eyebrowTone?: 'cyan' | 'violet' | 'amber';
  palette: AppPalette;
  right?: React.ReactNode;
}> = ({ eyebrow, titlePrefix, titleAccent, subtitle, eyebrowTone = 'cyan', palette, right }) => {
  const accentColor =
    eyebrowTone === 'violet' ? palette.violet : eyebrowTone === 'amber' ? palette.amber : palette.cyan;
  return (
    <View style={styles.headerRow}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.eyebrow, { color: accentColor }]}>{eyebrow}</Text>
        <Text style={[styles.pageTitle, { color: palette.textPrimary }]} accessibilityRole="header">
          {titlePrefix} <Text style={MOBILE_TYPOGRAPHY.editorialAccent}>{titleAccent}</Text>
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
};

export const Card: React.FC<{
  palette: AppPalette;
  children: React.ReactNode;
  accentBorder?: 'cyan' | 'violet' | 'amber' | 'rose' | 'emerald';
  style?: object;
}> = ({ palette, children, accentBorder, style }) => {
  const borderColor =
    accentBorder === 'cyan'
      ? palette.cyan
      : accentBorder === 'violet'
        ? palette.violet
        : accentBorder === 'amber'
          ? palette.amber
          : accentBorder === 'rose'
            ? palette.rose
            : accentBorder === 'emerald'
              ? palette.emerald
              : palette.border;
  return <View style={[styles.card, { backgroundColor: palette.surface, borderColor }, style]}>{children}</View>;
};

export function SegmentBar<T extends string>({
  options,
  value,
  onChange,
  palette,
  accent = 'cyan',
}: {
  options: Array<{ key: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
  palette: AppPalette;
  accent?: 'cyan' | 'violet';
}) {
  const soft = accent === 'violet' ? palette.violetSoft : palette.cyanSoft;
  const fg = accent === 'violet' ? palette.violet : palette.cyan;
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.segmentRow, { backgroundColor: palette.inset, borderColor: palette.border }]}
    >
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.72}
            onPress={() => {
              triggerSelectionHaptic();
              onChange(opt.key);
            }}
            accessibilityRole="tab"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected: active }}
            style={[styles.segmentBtn, active && { backgroundColor: soft, borderColor: fg }]}
          >
            <Text numberOfLines={1} style={[styles.segmentText, { color: active ? fg : palette.textMuted }]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export const PrimaryButton: React.FC<{
  label: string;
  onPress: () => void;
  palette: AppPalette;
  icon?: KarmIconName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: object;
}> = ({ label, onPress, palette, icon, loading, disabled, accessibilityLabel, style }) => (
  <TouchableOpacity
    activeOpacity={0.76}
    onPress={() => {
      triggerImpactHaptic('standard');
      onPress();
    }}
    disabled={disabled || loading}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel ?? label}
    accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
    style={[
      styles.primaryBtn,
      { backgroundColor: palette.cyan, opacity: disabled || loading ? 0.58 : 1 },
      style,
    ]}
  >
    {loading ? (
      <ActivityIndicator size="small" color={palette.onAccent} />
    ) : (
      <>
        {icon ? <KarmIcon name={IONICON_TO_KARM[icon] ?? icon} size={16} color={palette.onAccent} /> : null}
        <Text numberOfLines={1} style={[styles.primaryBtnText, { color: palette.onAccent }]}>
          {label}
        </Text>
      </>
    )}
  </TouchableOpacity>
);

export const SecondaryButton: React.FC<{
  label: string;
  onPress: () => void;
  palette: AppPalette;
  icon?: KarmIconName;
  disabled?: boolean;
  destructive?: boolean;
  accessibilityLabel?: string;
  style?: object;
}> = ({ label, onPress, palette, icon, disabled, destructive, accessibilityLabel, style }) => {
  const fg = destructive ? palette.rose : palette.textPrimary;
  return (
    <TouchableOpacity
      activeOpacity={0.72}
      onPress={() => {
        triggerImpactHaptic('soft');
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={[
        styles.secondaryBtn,
        {
          backgroundColor: palette.raised,
          borderColor: destructive ? palette.rose : palette.borderStrong,
          opacity: disabled ? 0.58 : 1,
        },
        style,
      ]}
    >
      {icon ? <KarmIcon name={IONICON_TO_KARM[icon] ?? icon} size={16} color={fg} /> : null}
      <Text numberOfLines={1} style={[styles.secondaryBtnText, { color: fg }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
};

export const FeedbackBanner: React.FC<{
  message: string | null;
  tone?: 'success' | 'warning' | 'error' | 'info';
  palette: AppPalette;
  onDismiss: () => void;
}> = ({ message, tone = 'info', palette, onDismiss }) => {
  if (!message) return null;
  const color =
    tone === 'success'
      ? palette.emerald
      : tone === 'warning'
        ? palette.amber
        : tone === 'error'
          ? palette.rose
          : palette.cyan;
  const bg =
    tone === 'success'
      ? palette.emeraldSoft
      : tone === 'warning'
        ? palette.amberSoft
        : tone === 'error'
          ? palette.roseSoft
          : palette.cyanSoft;
  const icon: KarmIconName =
    tone === 'success'
      ? 'success'
      : tone === 'warning'
        ? 'warning'
        : tone === 'error'
          ? 'error'
          : 'info';

  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: bg, borderColor: color }]}
    >
      <KarmIcon name={icon} size={17} color={color} state={tone === 'success' ? 'success' : tone === 'error' ? 'error' : tone === 'warning' ? 'warning' : 'default'} />
      <Text style={[styles.bannerText, { color: palette.textPrimary }]}>{message}</Text>
      <TouchableOpacity
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Dismiss notice"
        style={styles.bannerClose}
      >
        <KarmIcon name="close" size={16} color={palette.textSecondary} label="Dismiss notice" />
      </TouchableOpacity>
    </View>
  );
};

export const OfflineSyncStrip: React.FC<{
  queuedCount: number;
  palette: AppPalette;
  onFlush: () => void;
}> = ({ queuedCount, palette, onFlush }) => {
  if (queuedCount <= 0) return null;
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onFlush}
      accessibilityRole="button"
      accessibilityLabel={`${queuedCount} offline changes queued. Tap to sync now.`}
      style={[styles.offlineStrip, { backgroundColor: palette.amberSoft, borderColor: palette.amber }]}
    >
      <KarmIcon name="cloudOffline" size={16} color={palette.amber} state="warning" label="Offline changes queued" />
      <Text style={[styles.offlineText, { color: palette.textPrimary }]}>
        {queuedCount} offline change{queuedCount === 1 ? '' : 's'} queued · Tap to sync
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  eyebrow: { ...MOBILE_TYPOGRAPHY.eyebrow },
  pageTitle: { ...MOBILE_TYPOGRAPHY.pageTitle, marginTop: 3 },
  subtitle: { ...MOBILE_TYPOGRAPHY.supporting, marginTop: 4 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  segmentRow: { flexDirection: 'row', borderRadius: 13, borderWidth: 1, padding: 3 },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segmentText: { ...MOBILE_TYPOGRAPHY.cta, fontSize: 12.5 },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { ...MOBILE_TYPOGRAPHY.cta },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: { ...MOBILE_TYPOGRAPHY.cta, fontWeight: '600' },
  banner: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 2,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerText: { ...MOBILE_TYPOGRAPHY.supporting, fontWeight: '600', flex: 1 },
  bannerClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  offlineStrip: {
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offlineText: { ...MOBILE_TYPOGRAPHY.supporting, fontFamily: MONO_FONT, fontSize: 11.5, flex: 1 },
});
