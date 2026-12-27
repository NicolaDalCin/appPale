import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, spacing, typography } from '../../theme/tokens';

interface MacroRingsProps {
  calories: number;
  goalCalories: number;
  proteinG: number;
  goalProteinG: number;
  carbsG: number;
  goalCarbsG: number;
  fatG: number;
  goalFatG: number;
}

export function MacroRings({
  calories,
  goalCalories,
  proteinG,
  goalProteinG,
  carbsG,
  goalCarbsG,
  fatG,
  goalFatG,
}: MacroRingsProps) {
  const size = 132;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(1, Math.max(0, calories / Math.max(1, goalCalories)));
  const dashOffset = circumference * (1 - ratio);
  const remaining = Math.round(goalCalories - calories);
  const isOver = remaining < 0;

  return (
    <View style={styles.container}>
      <View style={styles.ringWrap}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={colors.surface3}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={isOver ? colors.warning : colors.accent}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            fill="none"
          />
        </Svg>
        <View style={styles.ringCenter}>
          <Text style={[styles.kcalBig, isOver && { color: colors.warning }]}>
            {Math.abs(remaining)}
          </Text>
          <Text style={styles.kcalSub}>{isOver ? 'kcal oltre' : 'kcal rim.'}</Text>
        </View>
      </View>

      <View style={styles.barsCol}>
        <MacroBar label="Proteine" value={proteinG} goal={goalProteinG} color={colors.accent} />
        <MacroBar label="Carboidrati" value={carbsG} goal={goalCarbsG} color={colors.secondary} />
        <MacroBar label="Grassi" value={fatG} goal={goalFatG} color={colors.warning} />
      </View>
    </View>
  );
}

function MacroBar({
  label,
  value,
  goal,
  color,
}: {
  label: string;
  value: number;
  goal: number;
  color: string;
}) {
  const pct = Math.min(100, Math.round((value / Math.max(1, goal)) * 100));
  return (
    <View style={styles.barItem}>
      <View style={styles.barHeader}>
        <Text style={styles.barLabel}>{label}</Text>
        <Text style={styles.barValue}>
          {Math.round(value)}
          <Text style={styles.barGoal}> / {Math.round(goal)}g</Text>
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  ringWrap: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kcalBig: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  kcalSub: {
    ...typography.monoLabel,
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 2,
  },
  barsCol: {
    flex: 1,
    gap: spacing.md,
  },
  barItem: {
    gap: 6,
  },
  barHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  barLabel: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  barValue: {
    fontSize: 13,
    color: colors.textPrimary,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  barGoal: {
    color: colors.textMuted,
    fontWeight: '500',
  },
  track: {
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.surface3,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
});
