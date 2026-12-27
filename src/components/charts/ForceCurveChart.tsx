import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import type { ForceCurvePoint } from '../../types/models';
import { colors, radii, spacing, typography } from '../../theme/tokens';

interface ForceCurveChartProps {
  primaryPoints: ForceCurvePoint[];
  primaryLabel: string;
  secondaryPoints?: ForceCurvePoint[];
  secondaryLabel?: string;
  unit?: 'N' | 'kg-eq';
  height?: number;
}

export function ForceCurveChart({
  primaryPoints,
  primaryLabel,
  secondaryPoints,
  secondaryLabel,
  unit = 'N',
  height = 200,
}: ForceCurveChartProps) {
  const width = 330;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const getVal = (p: ForceCurvePoint) => (unit === 'N' ? p.forceN : p.forceKgEq);

  const allValues = [
    ...primaryPoints.map(getVal),
    ...(secondaryPoints ? secondaryPoints.map(getVal) : []),
  ];
  const rawMax = Math.max(...allValues, 10);
  const rawMin = Math.min(...allValues, 0);
  const yMin = Math.max(0, Math.floor((rawMin * 0.85) / 5) * 5);
  const yMax = Math.ceil((rawMax * 1.12) / 5) * 5 || 10;
  const ySpan = Math.max(1, yMax - yMin);

  const xFor = (progressPct: number) => padLeft + (progressPct / 100) * innerW;
  const yFor = (val: number) => padTop + innerH - ((val - yMin) / ySpan) * innerH;

  const buildPath = (pts: ForceCurvePoint[]) =>
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.progressPct).toFixed(1)} ${yFor(getVal(p)).toFixed(1)}`)
      .join(' ');

  const primaryPath = buildPath(primaryPoints);
  const primaryArea =
    primaryPoints.length > 0
      ? `${primaryPath} L ${xFor(100).toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';
  const secondaryPath = secondaryPoints && secondaryPoints.length > 0 ? buildPath(secondaryPoints) : '';

  const peakPrimary = primaryPoints.reduce(
    (best, pt) => (getVal(pt) > getVal(best) ? pt : best),
    primaryPoints[0]
  );
  const minPrimary = primaryPoints.reduce(
    (best, pt) => (getVal(pt) < getVal(best) ? pt : best),
    primaryPoints[0]
  );

  const yTicks = [0, 0.33, 0.66, 1].map((t) => ({
    val: yMin + ySpan * t,
    y: padTop + innerH - t * innerH,
  }));

  return (
    <View style={styles.wrap}>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.accent }]} />
          <Text style={styles.legendText} numberOfLines={1}>
            {primaryLabel}
          </Text>
        </View>
        {secondaryLabel && secondaryPoints ? (
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.secondary }]} />
            <Text style={styles.legendText} numberOfLines={1}>
              {secondaryLabel}
            </Text>
          </View>
        ) : null}
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="forceGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={colors.accent} stopOpacity="0.22" />
            <Stop offset="100%" stopColor={colors.accent} stopOpacity="0.01" />
          </LinearGradient>
        </Defs>

        {yTicks.map((tick, idx) => (
          <React.Fragment key={idx}>
            <Line
              x1={padLeft}
              y1={tick.y}
              x2={width - padRight}
              y2={tick.y}
              stroke={colors.border}
              strokeDasharray={idx === 0 ? undefined : '4 4'}
              strokeWidth={1}
            />
            <SvgText
              x={padLeft - 6}
              y={tick.y + 4}
              fontSize={9.5}
              fill={colors.textMuted}
              textAnchor="end"
            >
              {unit === 'N' ? Math.round(tick.val) : tick.val.toFixed(1)}
            </SvgText>
          </React.Fragment>
        ))}

        {[0, 25, 50, 75, 100].map((pct) => (
          <SvgText
            key={pct}
            x={xFor(pct)}
            y={height - 10}
            fontSize={9.5}
            fill={colors.textMuted}
            textAnchor="middle"
          >
            {pct}%
          </SvgText>
        ))}

        {primaryArea && !secondaryPoints ? <Path d={primaryArea} fill="url(#forceGrad)" /> : null}

        {secondaryPath ? (
          <Path
            d={secondaryPath}
            fill="none"
            stroke={colors.secondary}
            strokeWidth={2.5}
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {primaryPath ? (
          <Path
            d={primaryPath}
            fill="none"
            stroke={colors.accent}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {peakPrimary ? (
          <>
            <Circle
              cx={xFor(peakPrimary.progressPct)}
              cy={yFor(getVal(peakPrimary))}
              r={4.5}
              fill={colors.bg}
              stroke={colors.accent}
              strokeWidth={2.2}
            />
            <SvgText
              x={Math.min(width - 42, Math.max(padLeft + 26, xFor(peakPrimary.progressPct)))}
              y={Math.max(12, yFor(getVal(peakPrimary)) - 9)}
              fontSize={10}
              fontWeight="700"
              fill={colors.accent}
              textAnchor="middle"
            >
              Max {unit === 'N' ? `${Math.round(peakPrimary.forceN)}N` : `${peakPrimary.forceKgEq.toFixed(1)}kg`}
            </SvgText>
          </>
        ) : null}

        {minPrimary && !secondaryPoints ? (
          <Circle
            cx={xFor(minPrimary.progressPct)}
            cy={yFor(getVal(minPrimary))}
            r={3.5}
            fill={colors.surface2}
            stroke={colors.textSecondary}
            strokeWidth={1.8}
          />
        ) : null}
      </Svg>

      <Text style={styles.axisCaption}>
        Asse X: avanzamento ROM (0% inizio → 100% chiusura) · Asse Y: forza percepita ({unit})
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '48%',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    ...typography.monoLabel,
    fontSize: 10,
    color: colors.textSecondary,
    textTransform: 'none',
    letterSpacing: 0.2,
  },
  axisCaption: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
