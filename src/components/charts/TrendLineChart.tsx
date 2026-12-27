import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { colors, radii, spacing } from '../../theme/tokens';

export interface TrendPoint {
  label: string;
  value: number;
}

interface TrendLineChartProps {
  points: TrendPoint[];
  unit: string;
  accentColor?: string;
  height?: number;
  emptyLabel?: string;
}

export function TrendLineChart({
  points,
  unit,
  accentColor = colors.accent,
  height = 160,
  emptyLabel = 'Ancora dati insufficienti per il grafico.',
}: TrendLineChartProps) {
  if (points.length === 0) {
    return (
      <View style={[styles.empty, { height }]}>
        <Text style={styles.emptyText}>{emptyLabel}</Text>
      </View>
    );
  }

  const width = 330;
  const padLeft = 40;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const values = points.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);
  const yMin = Math.max(0, minVal - span * 0.15);
  const yMax = maxVal + span * 0.18;
  const ySpan = Math.max(1, yMax - yMin);

  const xFor = (i: number) =>
    points.length === 1 ? padLeft + innerW / 2 : padLeft + (i / (points.length - 1)) * innerW;
  const yFor = (val: number) => padTop + innerH - ((val - yMin) / ySpan) * innerH;

  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.value).toFixed(1)}`)
    .join(' ');

  const area =
    points.length > 1
      ? `${path} L ${xFor(points.length - 1).toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  return (
    <View style={styles.wrap}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id={`trendGrad_${unit}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
            <Stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
          </LinearGradient>
        </Defs>

        {[0, 0.5, 1].map((t, idx) => {
          const y = padTop + innerH - t * innerH;
          const v = yMin + ySpan * t;
          return (
            <React.Fragment key={idx}>
              <Line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={colors.border}
                strokeDasharray={idx === 0 ? undefined : '4 4'}
                strokeWidth={1}
              />
              <SvgText x={padLeft - 6} y={y + 4} fontSize={9.5} fill={colors.textMuted} textAnchor="end">
                {v >= 100 ? Math.round(v) : v.toFixed(1)}
              </SvgText>
            </React.Fragment>
          );
        })}

        {area ? <Path d={area} fill={`url(#trendGrad_${unit})`} /> : null}
        {points.length > 1 ? (
          <Path d={path} fill="none" stroke={accentColor} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        ) : null}

        {points.map((p, i) => (
          <React.Fragment key={`${p.label}_${i}`}>
            <Circle
              cx={xFor(i)}
              cy={yFor(p.value)}
              r={3.8}
              fill={colors.bg}
              stroke={accentColor}
              strokeWidth={2}
            />
            {(points.length <= 6 || i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)) ? (
              <SvgText
                x={xFor(i)}
                y={height - 8}
                fontSize={9.5}
                fill={colors.textMuted}
                textAnchor="middle"
              >
                {p.label}
              </SvgText>
            ) : null}
          </React.Fragment>
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
  },
  empty: {
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
