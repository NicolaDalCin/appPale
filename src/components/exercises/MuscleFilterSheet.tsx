import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import {
  LOWER_BODY_MUSCLES,
  UPPER_BODY_MUSCLES,
  type RawMuscleOption,
} from '../../utils/muscles';
import { colors, radii, spacing, typography } from '../../theme/tokens';
import { AnatomicalMuscleAvatar } from './ExerciseThumbnail';

interface MuscleFilterSheetProps {
  visible: boolean;
  selectedMuscle: string; // 'all' | raw muscle id
  resultCount: number;
  onSelect: (muscleId: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export function MuscleFilterSheet({
  visible,
  selectedMuscle,
  resultCount,
  onSelect,
  onClear,
  onClose,
}: MuscleFilterSheetProps) {
  const renderCard = (m: RawMuscleOption) => {
    const active = selectedMuscle === m.id;
    return (
      <Pressable
        key={m.id}
        onPress={() => onSelect(active ? 'all' : m.id)}
        style={({ pressed }) => [
          styles.card,
          active && styles.cardActive,
          pressed && styles.cardPressed,
        ]}
      >
        <AnatomicalMuscleAvatar
          muscleId={m.id}
          view={m.view}
          size={40}
          highlightColor="#2563EB"
        />
        <Text
          style={[styles.cardLabel, active && styles.cardLabelActive]}
          numberOfLines={2}
        >
          {m.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>Gruppo muscolare</Text>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <X size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            <Text style={styles.sectionTitle}>Parte superiore</Text>
            <View style={styles.grid}>
              {UPPER_BODY_MUSCLES.map(renderCard)}
            </View>

            <Text style={[styles.sectionTitle, { marginTop: spacing.md }]}>
              Parte inferiore
            </Text>
            <View style={styles.grid}>
              {LOWER_BODY_MUSCLES.map(renderCard)}
            </View>
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.footerSafe}>
            <View style={styles.footer}>
              <Pressable onPress={onClear} style={styles.clearBtn}>
                <Text style={styles.clearTxt}>Cancella i filtri</Text>
              </Pressable>
              <Pressable onPress={onClose} style={styles.applyBtn}>
                <Text style={styles.applyTxt}>Mostra {resultCount} risultati</Text>
              </Pressable>
            </View>
          </SafeAreaView>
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
    maxHeight: '86%',
    paddingTop: spacing.sm,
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
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: {
    ...typography.title,
    fontSize: 19,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  card: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface2,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm + 2,
    minHeight: 62,
  },
  cardActive: {
    backgroundColor: 'rgba(37, 99, 235, 0.16)',
    borderColor: '#3B82F6',
  },
  cardPressed: {
    opacity: 0.78,
  },
  cardLabel: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.textPrimary,
    lineHeight: 16,
  },
  cardLabelActive: {
    color: '#93C5FD',
  },
  footerSafe: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  clearBtn: {
    paddingHorizontal: spacing.md,
    minHeight: 46,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearTxt: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  applyBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: radii.control,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
});
