import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { MuscleVolumeSlice } from '../../services/analytics/progressionEngine';
import { colors, radii, spacing, typography } from '../../theme/tokens';

interface MusclePieChartProps {
  slices: MuscleVolumeSlice[];
  size?: number;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildDonutArcPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const safeEnd = endAngle - startAngle >= 359.9 ? startAngle + 359.89 : endAngle;
  const largeArc = safeEnd - startAngle > 180 ? 1 : 0;

  const p1 = polarToCartesian(cx, cy, outerR, safeEnd);
  const p2 = polarToCartesian(cx, cy, outerR, startAngle);
  const p3 = polarToCartesian(cx, cy, innerR, startAngle);
  const p4 = polarToCartesian(cx, cy, innerR, safeEnd);

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 0 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 1 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function MusclePieChart({ slices, size = 212 }: MusclePieChartProps) {
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);

  const totalWeighted = slices.reduce((acc, s) => acc + s.weightedSets, 0);
  if (slices.length === 0 || totalWeighted <= 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>
          Completa qualche allenamento per vedere la ripartizione tra distretti.
        </Text>
      </View>
    );
  }

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.44;
  const innerR = size * 0.27;
  const gapDeg = slices.length > 1 ? 2.2 : 0;

  let cursorAngle = 0;
  const arcs = slices.map((slice) => {
    const sweep = (slice.weightedSets / totalWeighted) * 360;
    const start = cursorAngle + gapDeg / 2;
    const end = cursorAngle + Math.max(gapDeg + 0.5, sweep) - gapDeg / 2;
    cursorAngle += sweep;
    return {
      slice,
      path: buildDonutArcPath(
        cx,
        cy,
        selectedGroup === slice.group ? outerR + 4 : outerR,
        innerR,
        start,
        Math.max(start + 0.5, end)
      ),
    };
  });

  const activeSlice =
    slices.find((s) => s.group === selectedGroup) ?? null;

  return (
    <View style={styles.container}>
      <View style={styles.chartWrap}>
        <Svg width={size} height={size}>
          {arcs.map(({ slice, path }) => {
            const dimmed = activeSlice != null && activeSlice.group !== slice.group;
            return (
              <Path
                key={slice.group}
                d={path}
                fill={slice.color}
                fillOpacity={dimmed ? 0.35 : 0.96}
                onPress={() =>
                  setSelectedGroup((curr) => (curr === slice.group ? null : slice.group))
                }
              />
            );
          })}
        </Svg>
        <View style={styles.centerLabel} pointerEvents="none">
          <Text style={styles.centerBig}>
            {activeSlice ? activeSlice.weightedSets.toFixed(1) : totalWeighted.toFixed(1)}
          </Text>
          <Text style={styles.centerSub} numberOfLines={1}>
            {activeSlice ? activeSlice.shortLabel : 'serie eq.'}
          </Text>
          {activeSlice ? (
            <Text style={styles.centerPct}>{activeSlice.percentage.toFixed(0)}%</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.legend}>
        {slices.map((s) => {
          const isSelected = activeSlice?.group === s.group;
          return (
            <Pressable
              key={s.group}
              onPress={() => setSelectedGroup((curr) => (curr === s.group ? null : s.group))}
              style={[styles.legendRow, isSelected && styles.legendRowActive]}
            >
              <View style={[styles.swatch, { backgroundColor: s.color }]} />
              <View style={styles.legendInfo}>
                <Text style={styles.legendLabel}>{s.label}</Text>
                <Text style={styles.legendBreak}>
                  {s.directSets} dir.{s.indirectSets > 0 ? ` + ${s.indirectSets} sec. (×0.3)` : ''}
                </Text>
              </View>
              <View style={styles.legendRight}>
                <Text style={styles.legendVal}>{s.weightedSets.toFixed(1)}</Text>
                <Text style={styles.legendPct}>{s.percentage.toFixed(0)}%</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  chartWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 100,
  },
  centerBig: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  centerSub: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  centerPct: {
    fontSize: 12,
    color: colors.accent,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  legend: {
    width: '100%',
    gap: 2,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.inner,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  legendRowActive: {
    backgroundColor: colors.surface2,
    borderBottomColor: 'transparent',
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendInfo: {
    flex: 1,
    gap: 1,
  },
  legendLabel: {
    ...typography.bodyMedium,
    fontSize: 14,
  },
  legendBreak: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  legendRight: {
    alignItems: 'flex-end',
    gap: 1,
  },
  legendVal: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  legendPct: {
    fontSize: 11,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.caption,
    textAlign: 'center',
  },
});
