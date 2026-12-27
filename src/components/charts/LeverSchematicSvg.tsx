import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { ResistanceType } from '../../types/models';
import { colors, radii, spacing } from '../../theme/tokens';

interface LeverSchematicSvgProps {
  resistanceType: ResistanceType;
  loadArmM: number;
  effortArmM: number;
  startAngleDeg: number;
  endAngleDeg: number;
  pulleyRatio: 1 | 2;
}

export function LeverSchematicSvg({
  resistanceType,
  loadArmM,
  effortArmM,
  startAngleDeg,
  endAngleDeg,
  pulleyRatio,
}: LeverSchematicSvgProps) {
  const w = 320;
  const h = 136;
  const pivotX = 110;
  const pivotY = 82;
  const maxR = 76;
  const maxArm = Math.max(loadArmM, effortArmM, 0.5);
  const scale = maxR / maxArm;

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const midAngle = (startAngleDeg + endAngleDeg) / 2;

  const effX = pivotX + effortArmM * scale * Math.cos(toRad(-midAngle));
  const effY = pivotY + effortArmM * scale * Math.sin(toRad(-midAngle));
  const loadX = pivotX - Math.min(82, loadArmM * scale * 0.85) * Math.cos(toRad(-midAngle));
  const loadY = pivotY - Math.min(48, loadArmM * scale * 0.85) * Math.sin(toRad(-midAngle));

  return (
    <View style={styles.container}>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        {/* Griglia tecnica */}
        <Line x1={16} y1={pivotY} x2={w - 16} y2={pivotY} stroke={colors.border} strokeDasharray="3 4" />
        <Line x1={pivotX} y1={14} x2={pivotX} y2={h - 14} stroke={colors.border} strokeDasharray="3 4" />

        {resistanceType === 'cable_pulley' ? (
          <>
            <Rect x={24} y={28} width={38} height={74} rx={6} fill={colors.surface2} stroke={colors.borderStrong} />
            <Line x1={32} y1={48} x2={54} y2={48} stroke={colors.secondary} strokeWidth={3} />
            <Line x1={32} y1={60} x2={54} y2={60} stroke={colors.secondary} strokeWidth={3} />
            <Line x1={32} y1={72} x2={54} y2={72} stroke={colors.secondary} strokeWidth={3} />
            <Circle cx={136} cy={42} r={12} fill={colors.surface3} stroke={colors.secondary} strokeWidth={2} />
            {pulleyRatio === 2 ? (
              <Circle cx={92} cy={76} r={9} fill={colors.surface3} stroke={colors.accent} strokeWidth={2} />
            ) : null}
            <Line x1={43} y1={48} x2={136} y2={30} stroke={colors.textSecondary} strokeWidth={2} />
            <Line x1={148} y1={42} x2={252} y2={76} stroke={colors.accent} strokeWidth={2.5} />
            <Circle cx={252} cy={76} r={6} fill={colors.accent} />
            <SvgText x={252} y={98} fontSize={10} fill={colors.accent} textAnchor="middle">
              Impugnatura ({pulleyRatio === 2 ? '1:2' : '1:1'})
            </SvgText>
            <SvgText x={43} y={118} fontSize={10} fill={colors.textMuted} textAnchor="middle">
              Pacco pesi
            </SvgText>
          </>
        ) : (
          <>
            {/* Arco ROM */}
            <Path
              d={`M ${pivotX + 38 * Math.cos(toRad(-startAngleDeg))} ${pivotY + 38 * Math.sin(toRad(-startAngleDeg))} A 38 38 0 0 0 ${pivotX + 38 * Math.cos(toRad(-endAngleDeg))} ${pivotY + 38 * Math.sin(toRad(-endAngleDeg))}`}
              fill="none"
              stroke={colors.secondary}
              strokeWidth={1.8}
              strokeDasharray="3 3"
            />
            {/* Braccio carico */}
            <Line x1={pivotX} y1={pivotY} x2={loadX} y2={loadY} stroke={colors.secondary} strokeWidth={3.5} strokeLinecap="round" />
            <Circle cx={loadX} cy={loadY} r={10} fill={colors.surface2} stroke={colors.secondary} strokeWidth={2.5} />
            <SvgText x={loadX} y={loadY + 22} fontSize={9.5} fill={colors.secondary} textAnchor="middle">
              L_load {loadArmM.toFixed(2)}m
            </SvgText>

            {/* Braccio sforzo / impugnatura */}
            <Line x1={pivotX} y1={pivotY} x2={effX} y2={effY} stroke={colors.accent} strokeWidth={3.5} strokeLinecap="round" />
            <Circle cx={effX} cy={effY} r={7} fill={colors.accent} />
            <SvgText x={Math.min(w - 48, effX + 12)} y={effY - 10} fontSize={9.5} fill={colors.accent} textAnchor="middle">
              L_eff {effortArmM.toFixed(2)}m
            </SvgText>

            {/* Fulcro */}
            <Circle cx={pivotX} cy={pivotY} r={7} fill={colors.surface3} stroke={colors.textPrimary} strokeWidth={2} />
            <SvgText x={pivotX} y={pivotY + 24} fontSize={9.5} fill={colors.textMuted} textAnchor="middle">
              Perno ({startAngleDeg}°→{endAngleDeg}°)
            </SvgText>
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.xs,
    overflow: 'hidden',
  },
});
