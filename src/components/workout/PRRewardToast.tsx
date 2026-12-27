import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Trophy } from 'lucide-react-native';
import type { PRReward } from '../../services/analytics/progressionEngine';
import { colors, radii, spacing } from '../../theme/tokens';

interface PRRewardToastProps {
  rewards: PRReward[];
  onDismiss: () => void;
}

export function PRRewardToast({ rewards, onDismiss }: PRRewardToastProps) {
  const translateY = useSharedValue(-90);
  const opacity = useSharedValue(0);

  const visible = rewards.length > 0;
  const topReward = rewards[0];

  useEffect(() => {
    if (!visible) {
      translateY.value = withTiming(-90, { duration: 180 });
      opacity.value = withTiming(0, { duration: 160 });
      return;
    }
    translateY.value = withSpring(0, { damping: 16, stiffness: 220 });
    opacity.value = withTiming(1, { duration: 180 });

    const timer = setTimeout(onDismiss, 3800);
    return () => clearTimeout(timer);
  }, [visible, topReward, onDismiss, translateY, opacity]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  if (!topReward) return null;

  return (
    <Animated.View style={[styles.wrap, animStyle]} pointerEvents={visible ? 'auto' : 'none'}>
      <Pressable onPress={onDismiss} style={styles.toast}>
        <View style={styles.iconCircle}>
          <Trophy size={18} color={colors.warning} />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={1}>
            {topReward.label} · {topReward.deltaLabel}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {topReward.exerciseName}
            {rewards.length > 1 ? ` (+${rewards.length - 1} altro record)` : ''}
          </Text>
        </View>
        <Text style={styles.newVal}>
          {Number.isInteger(topReward.newValue)
            ? topReward.newValue
            : topReward.newValue.toFixed(1)}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 12,
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 40,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#1E2118',
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: 'rgba(163, 230, 53, 0.45)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accent,
  },
  sub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  newVal: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
