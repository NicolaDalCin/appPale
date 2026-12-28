import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AlertTriangle, Building2, Check, Divide, X } from 'lucide-react-native';
import type { AnomalyCheckResult } from '../../services/analytics/progressionEngine';
import { colors, radii, spacing, typography } from '../../theme/tokens';

interface AnomalyCheckModalProps {
  anomaly: AnomalyCheckResult | null;
  onExclude: () => void;
  onChangeGym: (newGymName: string) => void;
  onScaleWeight: (factor: 0.5 | 2) => void;
  onKeep: () => void;
}

export function AnomalyCheckModal({
  anomaly,
  onExclude,
  onChangeGym,
  onScaleWeight,
  onKeep,
}: AnomalyCheckModalProps) {
  const [gymMode, setGymMode] = useState(false);
  const [gymName, setGymName] = useState('');

  useEffect(() => {
    setGymMode(false);
    setGymName('');
  }, [anomaly]);

  if (!anomaly) return null;

  const isDrop = anomaly.direction === 'drop';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onKeep}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.topRow}>
            <View style={styles.iconCircle}>
              <AlertTriangle size={20} color={colors.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={2}>
                Controllo veloce su {anomaly.exerciseName}
              </Text>
            </View>
            <Pressable onPress={onKeep} hitSlop={8}>
              <X size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          <View style={styles.statsBox}>
            <View style={styles.statCell}>
              <Text style={styles.statLbl}>1RM attuale</Text>
              <Text style={styles.statVal}>{anomaly.currentE1RM} kg</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statLbl}>Media {anomaly.priorSessionsCount} sed.</Text>
              <Text style={styles.statVal}>{anomaly.avgRecentE1RM} kg</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statLbl}>Scarto</Text>
              <Text
                style={[
                  styles.statVal,
                  { color: isDrop ? colors.danger : colors.warning },
                ]}
              >
                {anomaly.deltaPct >= 0 ? '+' : ''}
                {anomaly.deltaPct}%
              </Text>
            </View>
          </View>

          {gymMode ? (
            <View style={styles.gymBox}>
              <Text style={styles.gymLbl}>Nome nuova palestra / macchinario</Text>
              <TextInput
                style={styles.input}
                value={gymName}
                onChangeText={setGymName}
                placeholder="Es. FitUp, McFIT"
                placeholderTextColor={colors.textMuted}
                autoFocus
              />
              <View style={styles.gymBtns}>
                <Pressable onPress={() => setGymMode(false)} style={styles.smallCancel}>
                  <Text style={styles.smallCancelTxt}>Indietro</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (gymName.trim()) onChangeGym(gymName.trim());
                  }}
                  style={styles.smallConfirm}
                >
                  <Text style={styles.smallConfirmTxt}>Salva palestra</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.actions}>
              <Pressable onPress={onExclude} style={styles.actionRow}>
                <AlertTriangle size={16} color={colors.warning} />
                <Text style={styles.actionTxt}>Oggi non sono al top / stanco / infortunio</Text>
              </Pressable>

              <Pressable onPress={() => setGymMode(true)} style={styles.actionRow}>
                <Building2 size={16} color={colors.secondary} />
                <Text style={styles.actionTxt}>Ho cambiato palestra / macchinario</Text>
              </Pressable>

              <View style={styles.scaleRow}>
                <View style={styles.scaleLeft}>
                  <Divide size={15} color={colors.textSecondary} />
                  <Text style={styles.actionTxt}>Errore inserimento</Text>
                </View>
                <View style={styles.scaleBtns}>
                  <Pressable onPress={() => onScaleWeight(0.5)} style={styles.scaleBtn}>
                    <Text style={styles.scaleBtnTxt}>÷ 2</Text>
                  </Pressable>
                  <Pressable onPress={() => onScaleWeight(2)} style={styles.scaleBtn}>
                    <Text style={styles.scaleBtnTxt}>× 2</Text>
                  </Pressable>
                </View>
              </View>

              <Pressable onPress={onKeep} style={[styles.actionRow, styles.keepRow]}>
                <Check size={16} color={colors.accent} />
                <Text style={[styles.actionTxt, { color: colors.accent }]}>
                  È un dato reale, mantieni
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#15181E',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#262B35',
    padding: spacing.lg,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.section,
    fontSize: 16,
  },
  statsBox: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    padding: spacing.md,
    gap: spacing.sm,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statLbl: {
    fontSize: 11,
    color: colors.textMuted,
  },
  statVal: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    gap: spacing.xs + 2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  keepRow: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accentBorder,
  },
  actionTxt: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  scaleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    gap: spacing.sm,
  },
  scaleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  scaleBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  scaleBtn: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    minHeight: 32,
    justifyContent: 'center',
  },
  scaleBtnTxt: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.secondary,
    fontVariant: ['tabular-nums'],
  },
  gymBox: {
    gap: spacing.sm,
  },
  gymLbl: {
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  input: {
    backgroundColor: colors.bg,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    fontSize: 15,
  },
  gymBtns: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  smallCancel: {
    flex: 1,
    minHeight: 42,
    borderRadius: radii.control,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallCancelTxt: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  smallConfirm: {
    flex: 1,
    minHeight: 42,
    borderRadius: radii.control,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallConfirmTxt: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0B0D10',
  },
});
