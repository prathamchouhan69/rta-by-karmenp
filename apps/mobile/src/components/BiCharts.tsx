import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import { formatInrCompactMobile, MONO_FONT, type AppPalette } from '../theme';

export interface ForecastChartPoint {
  period: string;
  conservativeInr: number;
  baseInr: number;
  upsideInr: number;
}

export const NativeForecastChart: React.FC<{
  data: ForecastChartPoint[];
  scenario: 'conservative' | 'base' | 'upside';
  palette: AppPalette;
}> = ({ data, scenario, palette }) => {
  const width = 320;
  const height = 148;
  const padX = 16;
  const padY = 16;

  const maxVal = Math.max(1, ...data.flatMap((d) => [d.conservativeInr, d.baseInr, d.upsideInr]));
  const minVal = Math.min(...data.flatMap((d) => [d.conservativeInr, d.baseInr, d.upsideInr])) * 0.88;
  const span = Math.max(1, maxVal - minVal);

  const toCoords = (selector: (p: ForecastChartPoint) => number) =>
    data.map((pt, idx) => {
      const x = padX + (idx / Math.max(1, data.length - 1)) * (width - padX * 2);
      const y = height - padY - ((selector(pt) - minVal) / span) * (height - padY * 2);
      return { x, y };
    });

  const toPointsStr = (coords: Array<{ x: number; y: number }>) =>
    coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  const consCoords = toCoords((p) => p.conservativeInr);
  const baseCoords = toCoords((p) => p.baseInr);
  const upCoords = toCoords((p) => p.upsideInr);

  const activeCoords =
    scenario === 'upside' ? upCoords : scenario === 'conservative' ? consCoords : baseCoords;
  const activeColor =
    scenario === 'upside' ? palette.emerald : scenario === 'conservative' ? palette.amber : palette.cyan;
  const activeFill =
    scenario === 'upside' ? palette.emeraldSoft : scenario === 'conservative' ? palette.amberSoft : palette.cyanSoft;

  const areaPath =
    activeCoords.length > 1
      ? `M ${activeCoords[0].x} ${height - padY} ` +
        activeCoords.map((c) => `L ${c.x} ${c.y}`).join(' ') +
        ` L ${activeCoords[activeCoords.length - 1].x} ${height - padY} Z`
      : '';

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0.25, 0.5, 0.75].map((ratio) => {
          const y = padY + ratio * (height - padY * 2);
          return (
            <Line
              key={ratio}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke={palette.border}
              strokeDasharray="3 4"
              strokeWidth={1}
            />
          );
        })}
        {areaPath ? <Path d={areaPath} fill={activeFill} /> : null}
        <Polyline
          points={toPointsStr(consCoords)}
          fill="none"
          stroke={scenario === 'conservative' ? palette.amber : palette.textMuted}
          strokeDasharray="4 4"
          strokeWidth={scenario === 'conservative' ? 2.6 : 1.3}
        />
        <Polyline
          points={toPointsStr(baseCoords)}
          fill="none"
          stroke={palette.cyan}
          strokeWidth={scenario === 'base' ? 3 : 1.4}
        />
        <Polyline
          points={toPointsStr(upCoords)}
          fill="none"
          stroke={palette.emerald}
          strokeWidth={scenario === 'upside' ? 3 : 1.4}
        />
        {activeCoords.map((c, idx) => (
          <Circle key={idx} cx={c.x} cy={c.y} r={idx >= 3 ? 4 : 2.8} fill={activeColor} />
        ))}
      </Svg>
      <View style={styles.axisRow}>
        {data.map((pt) => (
          <Text key={pt.period} style={[styles.axisLabel, { color: palette.textMuted }]}>
            {pt.period}
          </Text>
        ))}
      </View>
    </View>
  );
};

export const NativeGoalRing: React.FC<{
  pct: number;
  label: string;
  sublabel: string;
  color: string;
  palette: AppPalette;
}> = ({ pct, label, sublabel, color, palette }) => {
  const size = 56;
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circ - (clamped / 100) * circ;

  return (
    <View style={[styles.ringCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={palette.border} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={offset}
            strokeLinecap="round"
            rotation="-90"
            origin={`${size / 2}, ${size / 2}`}
            fill="none"
          />
        </Svg>
        <Text style={[styles.ringPct, { color: palette.textPrimary }]}>{clamped}%</Text>
      </View>
      <Text numberOfLines={1} style={[styles.ringLabel, { color: palette.textPrimary }]}>
        {label}
      </Text>
      <Text numberOfLines={1} style={[styles.ringSub, { color: palette.textMuted }]}>
        {sublabel}
      </Text>
    </View>
  );
};

export const NativeFunnelBars: React.FC<{
  stages: Array<{ stage: string; count: number; totalInr: number; weightedInr: number }>;
  palette: AppPalette;
  onSelectStage?: (stage: string) => void;
}> = ({ stages, palette, onSelectStage }) => {
  const maxVal = Math.max(1, ...stages.map((s) => s.totalInr));
  const colors = [palette.textMuted, palette.cyanDeep, palette.cyan, palette.violet, palette.emerald];

  return (
    <View style={{ gap: 10 }}>
      {stages.map((s, idx) => {
        const widthPct = Math.max(s.totalInr > 0 ? 10 : 3, Math.round((s.totalInr / maxVal) * 100));
        return (
          <TouchableOpacity
            key={s.stage}
            activeOpacity={0.75}
            onPress={() => onSelectStage?.(s.stage)}
            accessibilityRole="button"
            accessibilityLabel={`${s.stage}, ${s.count} deals, ${formatInrCompactMobile(s.totalInr)}`}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <View style={styles.funnelHeader}>
              <Text style={[styles.funnelLabel, { color: palette.textPrimary }]}>
                {s.stage} · {s.count}
              </Text>
              <Text style={[styles.funnelValue, { color: palette.textSecondary }]}>
                {formatInrCompactMobile(s.totalInr)} / wtd {formatInrCompactMobile(s.weightedInr)}
              </Text>
            </View>
            <View style={[styles.barTrack, { backgroundColor: palette.inset }]}>
              <View style={[styles.barFill, { width: `${widthPct}%`, backgroundColor: colors[idx % colors.length] }]} />
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export const NativeMonthlyBars: React.FC<{
  data: Array<{ label: string; valueInr: number }>;
  palette: AppPalette;
}> = ({ data, palette }) => {
  const width = 320;
  const height = 112;
  const maxVal = Math.max(1, ...data.map((d) => d.valueInr));
  const gap = 14;
  const barWidth = (width - gap * (data.length + 1)) / Math.max(1, data.length);

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {data.map((item, idx) => {
          const barH = Math.max(10, Math.round((item.valueInr / maxVal) * (height - 20)));
          const x = gap + idx * (barWidth + gap);
          const y = height - barH;
          const isLast = idx === data.length - 1;
          return (
            <Rect
              key={item.label}
              x={x}
              y={y}
              width={barWidth}
              height={barH}
              rx={6}
              fill={isLast ? palette.cyan : palette.violetSoft}
              stroke={isLast ? palette.cyan : palette.violet}
              strokeWidth={1}
            />
          );
        })}
      </Svg>
      <View style={styles.axisRow}>
        {data.map((d) => (
          <Text key={d.label} style={[styles.axisLabel, { color: palette.textMuted }]}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    marginTop: 6,
  },
  axisLabel: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  ringCard: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  ringPct: {
    position: 'absolute',
    fontFamily: MONO_FONT,
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  ringLabel: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  ringSub: {
    marginTop: 2,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  funnelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
    gap: 8,
  },
  funnelLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  funnelValue: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 9,
    borderRadius: 5,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 5,
  },
});
