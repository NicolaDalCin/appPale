import React, { useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { colors, radii, spacing } from '../../theme/tokens';

export interface TrendPoint {
  label: string;
  value: number;
}

interface TrendLineChartProps {
  points: TrendPoint[];
  secondaryPoints?: TrendPoint[];
  primaryLabel?: string;
  secondaryLabel?: string;
  unit: string;
  accentColor?: string;
  secondaryColor?: string;
  height?: number;
  emptyLabel?: string;
  interactive?: boolean;
  selectedIndex?: number | null;
  onSelectIndex?: (index: number) => void;
}

export function TrendLineChart({
  points,
  secondaryPoints,
  primaryLabel,
  secondaryLabel,
  unit,
  accentColor = colors.accent,
  secondaryColor = colors.secondary,
  height = 170,
  emptyLabel = 'Ancora dati insufficienti per il grafico.',
  interactive = false,
  selectedIndex = null,
  onSelectIndex,
}: TrendLineChartProps) {
  const [containerWidth, setContainerWidth] = useState(330);

  const width = 330;
  const padLeft = 42;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const xFor = (i: number, len: number) =>
    len <= 1 ? padLeft + innerW / 2 : padLeft + (i / (len - 1)) * innerW;

  const labelIndices = useMemo(() => {
    const len = points.length;
    if (len === 0) return new Set<number>();
    const candidates: number[] = [];
    if (len <= 5) {
      for (let i = 0; i < len; i++) candidates.push(i);
    } else {
      const step = (len - 1) / 3;
      candidates.push(0, Math.round(step), Math.round(step * 2), len - 1);
    }
    const chosen = new Set<number>();
    const usedLabels = new Set<string>();
    for (const idx of candidates) {
      const lbl = points[idx]?.label ?? '';
      if (idx === 0 || idx === len - 1 || !usedLabels.has(lbl)) {
        // Evita duplicati contigui sullo stesso giorno
        if (idx === len - 1 && chosen.size > 0 && usedLabels.has(lbl)) {
          continue;
        }
        chosen.add(idx);
        usedLabels.add(lbl);
      }
    }
    return chosen;
  }, [points]);

  if (points.length === 0) {
    return (
      <View style={[styles.empty, { height }]}>
        <Text style={styles.emptyText}>{emptyLabel}</Text>
      </View>
    );
  }

  const allValues = [
    ...points.map((p) => p.value),
    ...(secondaryPoints ? secondaryPoints.map((p) => p.value) : []),
  ];
  const minVal = Math.min(...allValues);
  const maxVal = Math.max(...allValues);
  const span = Math.max(1, maxVal - minVal);
  const yMin = Math.max(0, minVal - span * 0.16);
  const yMax = maxVal + span * 0.18;
  const ySpan = Math.max(1, yMax - yMin);

  const yFor = (val: number) => padTop + innerH - ((val - yMin) / ySpan) * innerH;

  const path = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xFor(i, points.length).toFixed(1)} ${yFor(p.value).toFixed(1)}`
    )
    .join(' ');

  const secPath =
    secondaryPoints && secondaryPoints.length > 1
      ? secondaryPoints
          .map(
            (p, i) =>
              `${i === 0 ? 'M' : 'L'} ${xFor(i, secondaryPoints.length).toFixed(1)} ${yFor(p.value).toFixed(1)}`
          )
          .join(' ')
      : '';

  const area =
    points.length > 1
      ? `${path} L ${xFor(points.length - 1, points.length).toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${xFor(0, points.length).toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setContainerWidth(w);
  };

  const selectFromEvent = (e: GestureResponderEvent) => {
    if (!interactive || !onSelectIndex || points.length === 0) return;
    if (points.length === 1) {
      onSelectIndex(0);
      return;
    }
    const localX = e.nativeEvent.locationX;
    const svgX = (localX / Math.max(1, containerWidth)) * width;
    const ratio = Math.max(0, Math.min(1, (svgX - padLeft) / innerW));
    const nearest = Math.round(ratio * (points.length - 1));
    onSelectIndex(nearest);
  };

  const safeSelected =
    selectedIndex != null && selectedIndex >= 0 && selectedIndex < points.length
      ? selectedIndex
      : null;

  const selectedX = safeSelected != null ? xFor(safeSelected, points.length) : 0;
  const selectedY = safeSelected != null ? yFor(points[safeSelected].value) : 0;

  return (
    <View style={styles.wrap}>
      {primaryLabel || secondaryLabel ? (
        <View style={styles.legendRow}>
          {primaryLabel ? (
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: accentColor }]} />
              <Text style={styles.legendText}>{primaryLabel}</Text>
            </View>
          ) : null}
          {secondaryLabel && secPath ? (
            <View style={styles.legendItem}>
              <View style={[styles.dash, { backgroundColor: secondaryColor }]} />
              <Text style={styles.legendText}>{secondaryLabel}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View
        onLayout={handleLayout}
        onStartShouldSetResponder={() => interactive}
        onMoveShouldSetResponder={() => interactive}
        onResponderTerminationRequest={() => false}
        onResponderGrant={selectFromEvent}
        onResponderMove={selectFromEvent}
      >
        <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
          <Defs>
            <LinearGradient
              id={`trendGrad_${unit.replace(/\W/g, '')}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <Stop offset="0%" stopColor={accentColor} stopOpacity="0.18" />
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
                <SvgText
                  x={padLeft - 6}
                  y={y + 4}
                  fontSize={9.5}
                  fill={colors.textMuted}
                  textAnchor="end"
                >
                  {v >= 100 ? Math.round(v) : v.toFixed(1)}
                </SvgText>
              </React.Fragment>
            );
          })}

          {area ? (
            <Path d={area} fill={`url(#trendGrad_${unit.replace(/\W/g, '')})`} />
          ) : null}
          {points.length > 1 ? (
            <Path
              d={path}
              fill="none"
              stroke={accentColor}
              strokeWidth={2.3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          {secPath ? (
            <Path
              d={secPath}
              fill="none"
              stroke={secondaryColor}
              strokeWidth={2}
              strokeDasharray="5 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {/* Crosshair verticale quando selezionato */}
          {safeSelected != null ? (
            <Line
              x1={selectedX}
              y1={padTop}
              x2={selectedX}
              y2={padTop + innerH}
              stroke={colors.textSecondary}
              strokeWidth={1.2}
              strokeDasharray="3 3"
              opacity={0.75}
            />
          ) : null}

          {points.map((p, i) => {
            const isSel = safeSelected === i;
            return (
              <React.Fragment key={`${p.label}_${i}`}>
                <Circle
                  cx={xFor(i, points.length)}
                  cy={yFor(p.value)}
                  r={isSel ? 5.5 : points.length > 16 ? 2.5 : 3.5}
                  fill={isSel ? accentColor : colors.bg}
                  stroke={isSel ? colors.textPrimary : accentColor}
                  strokeWidth={isSel ? 2.2 : 2}
                />
                {labelIndices.has(i) ? (
                  <SvgText
                    x={xFor(i, points.length)}
                    y={height - 8}
                    fontSize={9.5}
                    fill={isSel ? colors.textPrimary : colors.textMuted}
                    fontWeight={isSel ? '700' : '400'}
                    textAnchor={
                      i === 0 && points.length > 1
                        ? 'start'
                        : i === points.length - 1 && points.length > 1
                          ? 'end'
                          : 'middle'
                    }
                  >
                    {p.label}
                  </SvgText>
                ) : null}
              </React.Fragment>
            );
          })}
          {safeSelected != null ? (
            <Circle
              cx={selectedX}
              cy={selectedY}
              r={10}
              fill={accentColor}
              fillOpacity={0.18}
            />
          ) : null}
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  legendRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingHorizontal: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dash: {
    width: 12,
    height: 2.5,
    borderRadius: 2,
  },
  legendText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  empty: {
    backgroundColor: colors.surface1,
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
