import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { MONO_FONT, type AppPalette } from '../theme';
import { formatMobileAge, type MobileLiveChannelState } from '../lib/useMobileLiveChannel';

interface MobileLiveHeaderProps {
  palette: AppPalette;
  live: MobileLiveChannelState;
  alertCount: number;
  queuedCount: number;
  pinEnabled: boolean;
  onReconnect: () => void;
  onRefreshScan: () => Promise<unknown>;
  onOpenFlux: () => void;
  onOpenAlerts: () => void;
  onLockNow: () => void;
}

/**
 * In-app header below the system safe area. Holds: Brand · Flux (tap or long-press for scan
 * readout) · Single LiveStatus pill · Notifications · optional Lock icon.
 */
export const MobileLiveHeader: React.FC<MobileLiveHeaderProps> = ({
  palette,
  live,
  alertCount,
  queuedCount,
  pinEnabled,
  onReconnect,
  onRefreshScan,
  onOpenFlux,
  onOpenAlerts,
  onLockNow,
}) => {
  const insets = useSafeAreaInsets();
  const [modalMode, setModalMode] = useState<'flux' | 'status' | null>(null);
  const [, setAgeTick] = useState(0);

  useEffect(() => {
    if (live.status === 'paused') return;
    const id = setInterval(() => setAgeTick((n) => n + 1), 10_000);
    return () => clearInterval(id);
  }, [live.status]);

  const isDegraded = live.status === 'degraded' || live.ladderLevel >= 1;
  const statusColor =
    live.status === 'offline'
      ? palette.amber
      : live.status === 'paused'
        ? palette.violet
        : isDegraded
          ? live.ladderLevel >= 3
            ? palette.rose
            : palette.amber
          : palette.cyan;

  const statusLabel =
    live.status === 'offline'
      ? 'OFFLINE'
      : live.status === 'paused'
        ? 'PAUSED'
        : live.status === 'syncing' || live.status === 'connecting'
          ? 'SYNCING'
          : isDegraded
            ? live.ladderLabel.toUpperCase()
            : 'LIVE';

  const ageLabel = formatMobileAge(live.lastEventAtMs, live.clockOffsetMs);
  const totalBadge = alertCount + queuedCount;

  const openModal = (mode: 'flux' | 'status') => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setModalMode(mode);
    void onRefreshScan();
  };

  return (
    <>
      <View
        style={[
          styles.bar,
          {
            paddingTop: Math.max(insets.top, 8),
            backgroundColor: palette.tabBarBg,
            borderBottomColor: palette.border,
          },
        ]}
      >
        <View style={styles.row}>
          <Text accessibilityLabel="ṚTA by KARM" style={[styles.brand, { color: palette.textPrimary }]}>
            ṚTA by KARM
          </Text>

          <View style={styles.right}>
            {/* Flux icon button (tap or long-press shows what Flux is scanning) */}
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => openModal('flux')}
              onLongPress={() => openModal('flux')}
              delayLongPress={400}
              accessibilityRole="button"
              accessibilityLabel="Flux assistant — tap or long-press to inspect live scan"
              style={[
                styles.fluxBtn,
                { backgroundColor: palette.violetSoft, borderColor: palette.violet },
              ]}
            >
              <Ionicons name="sparkles" size={14} color={palette.violet} />
              <Text style={[styles.fluxText, { color: palette.textPrimary }]}>FLUX</Text>
            </TouchableOpacity>

            {/* Single LiveStatus pill */}
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => openModal('status')}
              accessibilityRole="button"
              accessibilityLabel={`Live status ${statusLabel}, updated ${ageLabel}`}
              style={[
                styles.statusPill,
                { backgroundColor: palette.inset, borderColor: statusColor },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: statusColor }]} />
              <Text style={[styles.statusText, { color: palette.textPrimary }]} numberOfLines={1}>
                {statusLabel}
              </Text>
            </TouchableOpacity>

            {/* Notifications / attention count */}
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => {
                void Haptics.selectionAsync();
                onOpenAlerts();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Attention items, ${totalBadge}`}
              style={[styles.iconBtn, { backgroundColor: palette.inset, borderColor: palette.border }]}
            >
              <Ionicons name="notifications-outline" size={17} color={palette.textPrimary} />
              {totalBadge > 0 ? (
                <View style={[styles.badge, { backgroundColor: palette.rose }]}>
                  <Text style={[styles.badgeText, { color: palette.onAccent }]}>
                    {totalBadge > 9 ? '9+' : totalBadge}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>

            {pinEnabled ? (
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  onLockNow();
                }}
                accessibilityRole="button"
                accessibilityLabel="Lock app now"
                style={[styles.iconBtn, { backgroundColor: palette.inset, borderColor: palette.border }]}
              >
                <Ionicons name="lock-closed-outline" size={16} color={palette.textPrimary} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>

      <Modal
        visible={modalMode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setModalMode(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setModalMode(null)}>
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: palette.surface, borderColor: palette.borderStrong },
            ]}
            onPress={() => {}}
          >
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetEyebrow, { color: modalMode === 'flux' ? palette.violet : statusColor }]}>
                {modalMode === 'flux' ? 'FLUX LIVE SCAN' : 'LIVE CHANNEL'}
              </Text>
              <TouchableOpacity onPress={() => setModalMode(null)} accessibilityLabel="Close">
                <Ionicons name="close" size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            {modalMode === 'flux' ? (
              <View style={styles.sheetBody}>
                <Text style={[styles.sheetTitle, { color: palette.textPrimary }]}>
                  What Flux is scanning now
                </Text>
                <View style={[styles.infoBox, { backgroundColor: palette.inset, borderColor: palette.border }]}>
                  <Text style={[styles.infoLine, { color: palette.textPrimary }]}>
                    {live.status === 'offline'
                      ? 'Offline — monitoring resumes automatically when reconnected.'
                      : live.scanSummary?.killSwitchActive
                        ? 'A1–A12 agents are paused by the global kill switch.'
                        : `${live.scanSummary?.enabledAgents ?? 0}/${live.scanSummary?.totalAgents ?? 12} A1–A12 agents active · ${live.ladderLabel}`}
                  </Text>
                  <Text style={[styles.infoMeta, { color: palette.textMuted }]}>
                    Event #{live.lastEventId} · Updated {ageLabel}
                  </Text>
                </View>
                <Text style={[styles.note, { color: palette.textMuted }]}>
                  Expo Go uses in-app safe-area spacing. Hardware iPhone 16 Pro Dynamic Island requires the native Xcode build in apps/mobile/ios-live-activity.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: palette.cyan }]}
                  onPress={() => {
                    setModalMode(null);
                    onOpenFlux();
                  }}
                >
                  <Ionicons name="sparkles" size={15} color={palette.onAccent} />
                  <Text style={[styles.primaryBtnText, { color: palette.onAccent }]}>Open Flux AI</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.sheetBody}>
                <Text style={[styles.sheetTitle, { color: palette.textPrimary }]}>
                  Connection &amp; Freshness
                </Text>
                <View style={[styles.infoBox, { backgroundColor: palette.inset, borderColor: palette.border }]}>
                  <Text style={[styles.infoLine, { color: statusColor }]}>
                    {statusLabel} · POLL · #{live.lastEventId}
                  </Text>
                  <Text style={[styles.infoMeta, { color: palette.textMuted }]}>
                    Updated {ageLabel} · Clock Δ {live.clockOffsetMs} ms
                  </Text>
                  <Text style={[styles.infoMeta, { color: palette.textMuted }]}>
                    Queued offline updates: {queuedCount}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: palette.cyan }]}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onReconnect();
                    setModalMode(null);
                  }}
                >
                  <Ionicons name="refresh" size={15} color={palette.onAccent} />
                  <Text style={[styles.primaryBtnText, { color: palette.onAccent }]}>Recheck Live Channel</Text>
                </TouchableOpacity>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  bar: {
    borderBottomWidth: 1,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brand: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  right: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    flexShrink: 1,
    alignItems: 'center',
    gap: 7,
  },
  fluxBtn: {
    minHeight: 44,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  fluxText: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  statusPill: {
    minHeight: 44,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 4, 10, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sheetEyebrow: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  sheetBody: {
    gap: 12,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  infoBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  infoLine: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  infoMeta: {
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  note: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  primaryBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
