import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';

interface SurfaceCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  accented?: boolean;
  padded?: boolean;
}

export function SurfaceCard({
  children,
  style,
  elevated = false,
  accented = false,
  padded = true,
}: SurfaceCardProps) {
  return (
    <View
      style={[
        styles.card,
        elevated && styles.elevated,
        accented && styles.accented,
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface1,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  elevated: {
    backgroundColor: colors.surface2,
    borderColor: colors.borderStrong,
  },
  accented: {
    borderColor: colors.accentBorder,
  },
  padded: {
    padding: spacing.lg,
  },
});
