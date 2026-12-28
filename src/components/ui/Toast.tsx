import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react-native';
import { colors, radii, spacing } from '../../theme/tokens';

export type ToastType = 'success' | 'info' | 'warning' | 'error';

export interface ToastOptions {
  title: string;
  subtitle?: string;
  type?: ToastType;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

const TOAST_META: Record<ToastType, { color: string; border: string }> = {
  success: { color: colors.accent, border: 'rgba(163, 230, 53, 0.42)' },
  info: { color: colors.secondary, border: 'rgba(56, 189, 248, 0.42)' },
  warning: { color: colors.warning, border: 'rgba(245, 158, 11, 0.45)' },
  error: { color: colors.danger, border: 'rgba(239, 68, 68, 0.45)' },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState<ToastOptions | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-20)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: -18, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setCurrent(null);
    });
  }, [opacity, translateY]);

  const showToast = useCallback(
    (options: ToastOptions) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setCurrent({ ...options, type: options.type ?? 'success' });
      opacity.setValue(0);
      translateY.setValue(-20);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, speed: 18, bounciness: 5, useNativeDriver: true }),
      ]).start();

      timerRef.current = setTimeout(() => {
        hideToast();
      }, options.durationMs ?? 2600);
    },
    [hideToast, opacity, translateY]
  );

  const tone = TOAST_META[current?.type ?? 'success'];

  const renderIcon = () => {
    const type = current?.type ?? 'success';
    if (type === 'info') return <Info size={18} color={tone.color} />;
    if (type === 'warning') return <AlertTriangle size={18} color={tone.color} />;
    if (type === 'error') return <AlertCircle size={18} color={tone.color} />;
    return <CheckCircle2 size={18} color={tone.color} />;
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {current ? (
        <View
          pointerEvents="box-none"
          style={[styles.overlay, { top: Math.max(insets.top + 8, 16) }]}
        >
          <Animated.View
            style={[
              styles.pill,
              {
                borderColor: tone.border,
                opacity,
                transform: [{ translateY }],
              },
            ]}
          >
            <Pressable onPress={hideToast} style={styles.pressable}>
              <View style={styles.iconWrap}>{renderIcon()}</View>
              <View style={styles.textCol}>
                <Text style={styles.title} numberOfLines={2}>
                  {current.title}
                </Text>
                {current.subtitle ? (
                  <Text style={styles.subtitle} numberOfLines={2}>
                    {current.subtitle}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 9999,
    alignItems: 'center',
  },
  pill: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#15181E',
    borderRadius: radii.card,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  pressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm + 4,
  },
  iconWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 16,
  },
});
