import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Activity,
  ArrowLeftRight,
  ChevronDown,
  Info,
  Plus,
  ScanLine,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { getServices } from '../services';
import {
  analyzeForceCurve,
  getForceProfileBias,
  getForceProfileBiasLabel,
  getResistanceTypeLabel,
} from '../services/biomechanics/biomechanicsEngine';
import type { BiomechanicsProfile, Exercise } from '../types/models';
import {
  ALL_RAW_MUSCLES,
  EQUIPMENT_FILTER_CARDS,
  getEquipmentLabelIt,
  getMuscleLabelIt,
  matchesEquipmentFilter,
} from '../utils/muscles';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { EmptyState } from '../components/ui/EmptyState';
import { ExerciseThumbnail } from '../components/exercises/ExerciseThumbnail';
import { EquipmentFilterSheet } from '../components/exercises/EquipmentFilterSheet';
import { MuscleFilterSheet } from '../components/exercises/MuscleFilterSheet';
import { useToast } from '../components/ui/Toast';
import { useConfirm } from '../components/ui/ConfirmDialog';
import type { RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function ExercisesScreen() {
  const nav = useNavigation<RootNav>();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [tab, setTab] = useState<'library' | 'bio'>('library');

  // Library state
  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<string>('all');
  const [equipmentFilter, setEquipmentFilter] = useState<string>('all');
  const [sheetOpen, setSheetOpen] = useState<'none' | 'equipment' | 'muscle'>('none');
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);

  // Biomechanics profiles state
  const [profiles, setProfiles] = useState<BiomechanicsProfile[]>([]);

  // Custom exercise modal
  const [createOpen, setCreateOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('shoulders');
  const [customEquip, setCustomEquip] = useState('machine');
  const [customInstr, setCustomInstr] = useState('');

  const loadMeta = useCallback(async () => {
    const svc = getServices();
    const [catalog, bios] = await Promise.all([
      svc.exercises.search({ limit: 1500 }),
      svc.biomechanics.listProfiles(),
    ]);
    setAllExercises(catalog);
    setProfiles(bios);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadMeta().catch(() => {});
    }, [loadMeta])
  );

  const filteredExercises = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (!matchesEquipmentFilter(ex.equipment, equipmentFilter)) return false;
      if (muscleFilter !== 'all') {
        const primary = (ex.primaryMuscles[0] ?? '').toLowerCase();
        if (primary !== muscleFilter.toLowerCase()) return false;
      }
      if (q.length > 0) {
        const matchName = ex.name.toLowerCase().includes(q);
        const matchMuscle = getMuscleLabelIt(ex.primaryMuscles[0]).toLowerCase().includes(q);
        const matchEquip = getEquipmentLabelIt(ex.equipment).toLowerCase().includes(q);
        if (!matchName && !matchMuscle && !matchEquip) return false;
      }
      return true;
    });
  }, [allExercises, query, equipmentFilter, muscleFilter]);

  const handleCreateCustom = async () => {
    if (!customName.trim()) {
      showToast({ title: 'Nome richiesto', type: 'warning' });
      return;
    }
    await getServices().exercises.createCustom({
      name: customName.trim(),
      force: null,
      level: 'intermediate',
      mechanic: 'compound',
      equipment: customEquip.trim() || 'machine',
      primaryMuscles: [customMuscle.trim() || 'middle back'],
      secondaryMuscles: [],
      instructions: customInstr
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      category: 'strength',
      images: [],
    });
    setCreateOpen(false);
    setCustomName('');
    setCustomInstr('');
    loadMeta();
  };

  const handleDeleteProfile = async (p: BiomechanicsProfile) => {
    const ok = await confirm({
      title: 'Elimina profilo',
      message: `Rimuovere "${p.name}"?`,
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().biomechanics.deleteProfile(p.id);
    showToast({ title: 'Profilo eliminato', type: 'info' });
    loadMeta();
  };

  const equipLabel =
    equipmentFilter === 'all'
      ? "Tutta l'attrezzatura"
      : EQUIPMENT_FILTER_CARDS.find((c) => c.id === equipmentFilter)?.label ??
        getEquipmentLabelIt(equipmentFilter);

  const muscleLabel =
    muscleFilter === 'all'
      ? 'Tutti i muscoli'
      : ALL_RAW_MUSCLES.find((m) => m.id === muscleFilter)?.label ??
        getMuscleLabelIt(muscleFilter);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Esercizi</Text>
        {tab === 'library' ? (
          <Pressable
            onPress={() => setCreateOpen(true)}
            style={styles.headerBtn}
            accessibilityLabel="Crea esercizio personalizzato"
          >
            <Plus size={20} color={colors.textPrimary} />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => nav.navigate('MachineScanner')}
            style={[styles.headerBtn, styles.headerBtnAccent]}
            accessibilityLabel="Scansiona macchinario"
          >
            <ScanLine size={19} color={colors.accent} />
          </Pressable>
        )}
      </View>

      {/* Switch pulito Libreria / Biomeccanica */}
      <View style={styles.segment}>
        <Pressable
          onPress={() => setTab('library')}
          style={[styles.segBtn, tab === 'library' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, tab === 'library' && styles.segTextActive]}>
            Libreria
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('bio')}
          style={[styles.segBtn, tab === 'bio' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, tab === 'bio' && styles.segTextActive]}>
            Biomeccanica ({profiles.length})
          </Text>
        </Pressable>
      </View>

      {tab === 'library' ? (
        <View style={styles.body}>
          <View style={styles.searchWrap}>
            <Search size={18} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Cerca esercizio"
              placeholderTextColor={colors.textMuted}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <X size={16} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {/* Due soli pulsanti filtro affiancati 50% / 50% */}
          <View style={styles.filterButtons}>
            <Pressable
              onPress={() => setSheetOpen('equipment')}
              style={[
                styles.filterBtn,
                equipmentFilter !== 'all' && styles.filterBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.filterBtnText,
                  equipmentFilter !== 'all' && styles.filterBtnTextActive,
                ]}
                numberOfLines={1}
              >
                {equipLabel}
              </Text>
              <ChevronDown
                size={15}
                color={equipmentFilter !== 'all' ? colors.secondary : colors.textSecondary}
              />
            </Pressable>
            <Pressable
              onPress={() => setSheetOpen('muscle')}
              style={[
                styles.filterBtn,
                muscleFilter !== 'all' && styles.filterBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.filterBtnText,
                  muscleFilter !== 'all' && styles.filterBtnTextActive,
                ]}
                numberOfLines={1}
              >
                {muscleLabel}
              </Text>
              <ChevronDown
                size={15}
                color={muscleFilter !== 'all' ? colors.secondary : colors.textSecondary}
              />
            </Pressable>
          </View>

          <FlatList
            data={filteredExercises}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            renderItem={({ item }) => (
              <Pressable
                onPress={() =>
                  nav.navigate('ExerciseDetail', { exerciseId: item.id, exercise: item })
                }
                style={({ pressed }) => [styles.exRow, pressed && styles.exRowPressed]}
              >
                <ExerciseThumbnail exercise={item} size={46} shape="circle" />
                <View style={styles.exInfo}>
                  <Text style={styles.exName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.exMuscle} numberOfLines={1}>
                    {getMuscleLabelIt(item.primaryMuscles[0])}
                  </Text>
                </View>
                <Info size={19} color={colors.textSecondary} />
              </Pressable>
            )}
            ListEmptyComponent={
              <EmptyState
                icon={<Search size={20} color={colors.textSecondary} />}
                title="Nessun esercizio trovato"
                description="Prova un altro filtro o crea un esercizio personalizzato."
                actionLabel="Crea esercizio"
                onAction={() => setCreateOpen(true)}
              />
            }
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.bioContent} showsVerticalScrollIndicator={false}>
          <View style={styles.bioActionRow}>
            <TactileButton
              label="Scansiona Macchinario"
              onPress={() => nav.navigate('MachineScanner')}
              icon={<ScanLine size={16} color={colors.onAccent} />}
              style={{ flex: 1 }}
            />
            <TactileButton
              label="Converti"
              variant="surface"
              onPress={() => nav.navigate('LoadConverter')}
              icon={<ArrowLeftRight size={16} color={colors.secondary} />}
            />
          </View>

          {profiles.map((p) => {
            const norm = analyzeForceCurve(p, 10, { includeTare: false });
            const biasLabel = getForceProfileBiasLabel(getForceProfileBias(norm));
            return (
              <Pressable
                key={p.id}
                onPress={() => nav.navigate('BiomechanicsLab', { profileId: p.id })}
              >
                <SurfaceCard style={styles.bioCard}>
                  <View style={styles.bioTop}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.bioName}>{p.name}</Text>
                      <Text style={styles.bioSub}>
                        {getResistanceTypeLabel(p.resistanceType)} · {p.gymLabel || p.exerciseName}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => handleDeleteProfile(p)}
                      style={styles.delBtn}
                      hitSlop={8}
                    >
                      <Trash2 size={15} color={colors.danger} />
                    </Pressable>
                  </View>

                  <View style={styles.biasBadge}>
                    <Text style={styles.biasBadgeTxt}>{biasLabel}</Text>
                  </View>

                  <View style={styles.bioMetricsRow}>
                    <View style={styles.bioStat}>
                      <Text style={styles.bioStatLbl}>Picco / 10 kg</Text>
                      <Text style={styles.bioStatVal}>{norm.peakForceN.toFixed(0)} N</Text>
                    </View>
                    <View style={styles.bioStat}>
                      <Text style={styles.bioStatLbl}>Lavoro</Text>
                      <Text style={[styles.bioStatVal, { color: colors.accent }]}>
                        {norm.workPerRepJ.toFixed(0)} J
                      </Text>
                    </View>
                    <View style={styles.bioStat}>
                      <Text style={styles.bioStatLbl}>Potenza</Text>
                      <Text style={[styles.bioStatVal, { color: colors.secondary }]}>
                        {norm.avgPowerW.toFixed(0)} W
                      </Text>
                    </View>
                  </View>
                </SurfaceCard>
              </Pressable>
            );
          })}

          <TactileButton
            label="Nuovo Profilo Manuale"
            variant="surface"
            icon={<Activity size={16} color={colors.textPrimary} />}
            onPress={() => nav.navigate('BiomechanicsLab')}
          />
        </ScrollView>
      )}

      <EquipmentFilterSheet
        visible={sheetOpen === 'equipment'}
        selectedId={equipmentFilter}
        resultCount={filteredExercises.length}
        onSelect={(id) => setEquipmentFilter(id)}
        onClear={() => setEquipmentFilter('all')}
        onClose={() => setSheetOpen('none')}
      />

      <MuscleFilterSheet
        visible={sheetOpen === 'muscle'}
        selectedMuscle={muscleFilter}
        resultCount={filteredExercises.length}
        onSelect={(id) => setMuscleFilter(id)}
        onClear={() => setMuscleFilter('all')}
        onClose={() => setSheetOpen('none')}
      />

      {/* Modal creazione esercizio custom */}
      <Modal visible={createOpen} animationType="slide" onRequestClose={() => setCreateOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Nuovo esercizio</Text>
            <Pressable onPress={() => setCreateOpen(false)} style={styles.headerBtn}>
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Nome esercizio</Text>
              <TextInput
                style={styles.input}
                value={customName}
                onChangeText={setCustomName}
                placeholder="Es. Row convergente Technogym"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Muscolo principale</Text>
              <View style={styles.wrapChips}>
                {ALL_RAW_MUSCLES.map((m) => (
                  <ChipFilter
                    key={m.id}
                    label={m.label}
                    active={customMuscle === m.id}
                    onPress={() => setCustomMuscle(m.id)}
                  />
                ))}
              </View>
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Attrezzatura</Text>
              <View style={styles.wrapChips}>
                {EQUIPMENT_FILTER_CARDS.map((eq) => (
                  <ChipFilter
                    key={eq.id}
                    label={eq.label}
                    active={customEquip === eq.id}
                    onPress={() => setCustomEquip(eq.id)}
                    tone="secondary"
                  />
                ))}
              </View>
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Note o istruzioni (una per riga)</Text>
              <TextInput
                style={[styles.input, { minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }]}
                value={customInstr}
                onChangeText={setCustomInstr}
                placeholder="Imposta altezza sedile...\nControlla il ritorno..."
                placeholderTextColor={colors.textMuted}
                multiline
              />
            </View>
            <TactileButton label="Salva esercizio" onPress={handleCreateCustom} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: {
    ...typography.display,
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnAccent: {
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentMuted,
  },
  segment: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    padding: 3,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: radii.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: colors.surface3,
  },
  segText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  segTextActive: {
    color: colors.textPrimary,
  },
  body: {
    flex: 1,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    borderRadius: radii.control,
    backgroundColor: colors.surface1,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
  },
  filterButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  filterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: radii.control,
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.sm,
  },
  filterBtnActive: {
    backgroundColor: colors.secondaryMuted,
  },
  filterBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  filterBtnTextActive: {
    color: colors.secondary,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 62,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 4,
    gap: spacing.md,
    minHeight: 66,
  },
  exRowPressed: {
    opacity: 0.72,
  },
  exInfo: {
    flex: 1,
    gap: 2,
  },
  exName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  exMuscle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  bioContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  bioActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  bioCard: {
    gap: spacing.sm + 2,
  },
  bioTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  bioName: {
    ...typography.section,
  },
  bioSub: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  biasBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  biasBadgeTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.secondary,
  },
  delBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.dangerMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bioMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  bioStat: {
    gap: 2,
  },
  bioStatLbl: {
    fontSize: 11,
    color: colors.textMuted,
  },
  bioStatVal: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  modalSafe: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    ...typography.title,
  },
  modalBody: {
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  field: {
    gap: spacing.xs + 2,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  input: {
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontSize: 15,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
});
