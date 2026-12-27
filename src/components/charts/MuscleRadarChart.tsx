import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import type { RadarAxisDatum } from '../../services/analytics/progressionEngine';
import { colors, spacing } from '../../theme/tokens';

interface MuscleRadarChartProps {
  data: RadarAxisDatum[];
  showPrevious?: boolean;
  size?: number;
}

export function MuscleRadarChart({
  data,
  showPrevious = true,
  size = 260,
}: MuscleRadarChartProps) {
  const vbWidth = 360;
  const vbHeight = 276;
  const cx = vbWidth / 2;
  const cy = vbHeight / 2;
  const radius = 84;
  const labelRadius = 108;
  const rings = [0.25, 0.5, 0.75, 1];
  const count = data.length || 6;

  const pointAt = (index: number, factor: number, r = radius) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    return {
      x: cx + r * factor * Math.cos(angle),
      y: cy + r * factor * Math.sin(angle),
    };
  };

  const toPointsStr = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const currentPts = data.map((d, i) => pointAt(i, Math.max(0.06, d.currentNorm)));
  const previousPts = data.map((d, i) => pointAt(i, Math.max(0.06, d.previousNorm)));
  const hasPrevious = showPrevious && data.some((d) => d.previousSets > 0);
  const hasCurrent = data.some((d) => d.currentSets > 0);

  return (
    <View style={styles.wrap}>
      <Svg width="100%" height={size} viewBox={`0 0 ${vbWidth} ${vbHeight}`}>
        {/* Anelli esagonali concentrici */}
        {rings.map((ring) => (
          <Polygon
            key={ring}
            points={toPointsStr(data.map((_, i) => pointAt(i, ring)))}
            fill="none"
            stroke={colors.borderStrong}
            strokeWidth={ring === 1 ? 1.2 : 0.8}
          />
        ))}

        {/* Assi radiali */}
        {data.map((d, i) => {
          const outer = pointAt(i, 1);
          return (
            <Line
              key={`axis_${d.axis}`}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke={colors.border}
              strokeWidth={1}
            />
          );
        })}

        {/* Area periodo Precedente */}
        {hasPrevious ? (
          <Polygon
            points={toPointsStr(previousPts)}
            fill="rgba(148, 163, 184, 0.14)"
            stroke="rgba(148, 163, 184, 0.65)"
            strokeWidth={1.6}
            strokeDasharray="4 4"
          />
        ) : null}

        {/* Area periodo Attuale */}
        {hasCurrent ? (
          <>
            <Polygon
              points={toPointsStr(currentPts)}
              fill="rgba(56, 189, 248, 0.28)"
              stroke={colors.secondary}
              strokeWidth={2.2}
            />
            {currentPts.map((pt, i) => (
              <Circle
                key={`dot_${data[i].axis}`}
                cx={pt.x}
                cy={pt.y}
                r={3.5}
                fill={colors.secondary}
              />
            ))}
          </>
        ) : null}

        {/* Etichette vertici */}
        {data.map((d, i) => {
          const lp = pointAt(i, 1, labelRadius);
          const textAnchor =
            Math.abs(lp.x - cx) < 12 ? 'middle' : lp.x > cx ? 'start' : 'end';
          return (
            <SvgText
              key={`lbl_${d.axis}`}
              x={lp.x}
              y={lp.y + 4}
              fontSize={12}
              fontWeight="600"
              fill={d.currentSets > 0 ? colors.textPrimary : colors.textSecondary}
              textAnchor={textAnchor}
            >
              {d.label}
            </SvgText>
          );
        })}
      </Svg>

      {/* Legenda essenziale */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.secondary }]} />
          <Text style={styles.legendText}>Attuale</Text>
        </View>
        {showPrevious ? (
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.textMuted }]} />
            <Text style={styles.legendText}>Precedente</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
