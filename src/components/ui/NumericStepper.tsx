import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { colors, radii, spacing, typography } from '../../theme/tokens';

interface NumericStepperProps {
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  label?: string;
}

export function NumericStepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  unit,
  label,
}: NumericStepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100));

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row}>
        <Pressable
          onPress={() => onChange(clamp(value - step))}
          style={styles.btn}
          accessibilityLabel={`Riduci ${label ?? 'valore'}`}
        >
          <Minus size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.valBox}>
          <Text style={styles.val}>
            {Number.isInteger(value) ? value : value.toFixed(1)}
            {unit ? <Text style={styles.unit}> {unit}</Text> : null}
          </Text>
        </View>
        <Pressable
          onPress={() => onChange(clamp(value + step))}
          style={styles.btn}
          accessibilityLabel={`Aumenta ${label ?? 'valore'}`}
        >
          <Plus size={18} color={colors.textPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
  },
  label: {
    ...typography.monoLabel,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  btn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  val: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
  },
});
