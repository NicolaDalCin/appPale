import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';

interface ChipFilterProps {
  label: string;
  active: boolean;
  onPress: () => void;
  tone?: 'accent' | 'secondary';
}

export function ChipFilter({ label, active, onPress, tone = 'accent' }: ChipFilterProps) {
  const activeBg = tone === 'accent' ? colors.accentMuted : colors.secondaryMuted;
  const activeBorder = tone === 'accent' ? colors.accentBorder : colors.secondaryBorder;
  const activeText = tone === 'accent' ? colors.accent : colors.secondary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.chip,
        active && {
          backgroundColor: activeBg,
          borderColor: activeBorder,
        },
      ]}
    >
      <Text
        style={[
          styles.label,
          active && { color: activeText, fontWeight: '600' },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
    textTransform: 'capitalize',
  },
});
