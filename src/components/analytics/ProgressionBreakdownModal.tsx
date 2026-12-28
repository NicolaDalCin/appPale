import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, X } from 'lucide-react-native';
import type { MuscleProgressionRow } from '../../services/analytics/progressionEngine';
import { colors, radii, spacing, typography } from '../../theme/tokens';

interface ProgressionBreakdownModalProps {
  row: MuscleProgressionRow | null;
  windowLabel: string;
  onClose: () => void;
  onPressExercise: (exerciseId: string) => void;
}

export function ProgressionBreakdownModal({
  row,
  windowLabel,
  onClose,
  onPressExercise,
}: ProgressionBreakdownModalProps) {
  const positive = (row?.deltaPct ?? 0) >= 0;

  return (
    <Modal
      visible={row != null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {row ? (
            <>
              <View style={styles.header}>
                <View style={styles.titleRow}>
                  <View style={[styles.dot, { backgroundColor: row.color }]} />
                  <Text style={styles.title} numberOfLines={1}>
                    {row.label}
                  </Text>
                  <View style={styles.winBadge}>
                    <Text style={styles.winText}>{windowLabel}</Text>
                  </View>
                </View>
                <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
                  <X size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLbl}>
                  Media pesata ({row.exercisesCount}{' '}
                  {row.exercisesCount === 1 ? 'esercizio' : 'esercizi'})
                </Text>
                <Text
                  style={[
                    styles.summaryPct,
                    { color: positive ? colors.accent : colors.danger },
                  ]}
                >
                  {positive ? '+' : ''}
                  {row.deltaPct.toFixed(1)}%
                </Text>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.list}
              >
                {row.exerciseBreakdown.map((ex, idx) => {
                  const exPos = ex.deltaPct >= 0;
                  return (
                    <Pressable
                      key={`${ex.exerciseId}_${ex.gymName ?? 'default'}_${idx}`}
                      onPress={() => onPressExercise(ex.exerciseId)}
                      style={({ pressed }) => [
                        styles.item,
                        pressed && styles.itemPressed,
                      ]}
                    >
                      <View style={styles.itemLeft}>
                        <Text style={styles.exName} numberOfLines={2}>
                          {ex.exerciseName}
                        </Text>
                        <View style={styles.metaRow}>
                          <Text style={styles.e1Text}>
                            {ex.baselineE1RM.toFixed(1)} kg → {ex.currentE1RM.toFixed(1)} kg
                          </Text>
                          {ex.gymName ? (
                            <View style={styles.gymBadge}>
                              <Text style={styles.gymTxt}>{ex.gymName}</Text>
                            </View>
                          ) : null}
                          <Text style={styles.sessTxt}>{ex.sessionsCount} sed.</Text>
                          <View style={styles.weightBadge}>
                            <Text style={styles.weightTxt}>peso {ex.weightPct}%</Text>
                          </View>
                        </View>
                      </View>
                      <View style={styles.itemRight}>
                        <Text
                          style={[
                            styles.exPct,
                            { color: exPos ? colors.accent : colors.danger },
                          ]}
                        >
                          {exPos ? '+' : ''}
                          {ex.deltaPct.toFixed(1)}%
                        </Text>
                        <ChevronRight size={15} color={colors.textMuted} />
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <SafeAreaView edges={['bottom']} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    maxHeight: '78%',
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  title: {
    ...typography.title,
    fontSize: 19,
  },
  winBadge: {
    backgroundColor: colors.surface2,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  winText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  summaryLbl: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  summaryPct: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  list: {
    gap: spacing.xs + 2,
    paddingBottom: spacing.md,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface2,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  itemPressed: {
    opacity: 0.78,
  },
  itemLeft: {
    flex: 1,
    gap: 4,
  },
  exName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  e1Text: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  gymBadge: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  gymTxt: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.secondary,
  },
  sessTxt: {
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  weightBadge: {
    backgroundColor: colors.accentMuted,
    borderRadius: radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  weightTxt: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  exPct: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
