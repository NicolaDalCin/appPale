import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, Info, Search, X } from 'lucide-react-native';
import { getServices } from '../../services';
import type { Exercise } from '../../types/models';
import {
  MUSCLE_GROUPS,
  QUICK_EQUIPMENT_FILTERS,
  getEquipmentLabelIt,
  getMuscleLabelIt,
  getPrimaryMuscleGroup,
  getRawMusclesForGroup,
  type MuscleGroupId,
} from '../../utils/muscles';
import {
  classifyMovementPattern,
  getMovementPatternLabelIt,
  type MovementPattern,
} from '../../utils/movementPattern';
import { colors, radii, spacing, typography } from '../../theme/tokens';
import { ChipFilter } from '../ui/ChipFilter';
import { TactileButton } from '../ui/TactileButton';
import { ExerciseThumbnail } from './ExerciseThumbnail';

export interface ExercisePickerModalProps {
  visible: boolean;
  mode: 'add' | 'replace';
  title?: string;
  /** Quando si sostituisce un esercizio, mostra in "Esercizi suggeriti" solo lo stesso distretto primario. */
  referenceExercise?: Pick<Exercise, 'id' | 'name' | 'primaryMuscles' | 'mechanic' | 'force'> | null;
  /** Se impostato (es. convertitore biomeccanico), filtra solo esercizi con lo stesso pattern motorio e distretto primario. */
  requiredPattern?: MovementPattern | null;
  requiredPrimaryGroup?: MuscleGroupId | null;
  excludeExerciseId?: string | null;
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
  onInspectExercise?: (exercise: Exercise) => void;
}

export function ExercisePickerModal({
  visible,
  mode,
  title,
  referenceExercise,
  requiredPattern,
  requiredPrimaryGroup,
  excludeExerciseId,
  onClose,
  onSelect,
  onInspectExercise,
}: ExercisePickerModalProps) {
  const [query, setQuery] = useState('');
  const [equipmentFilter, setEquipmentFilter] = useState<string>('all');
  const [muscleGroupFilter, setMuscleGroupFilter] = useState<MuscleGroupId | 'all'>('all');
  const [openDropdown, setOpenDropdown] = useState<'none' | 'equipment' | 'muscle'>('none');

  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  // Inline create exercise state
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState('chest');
  const [newEquip, setNewEquip] = useState('machine');

  const loadData = useCallback(async () => {
    const svc = getServices();
    const [catalog, recents] = await Promise.all([
      svc.exercises.search({ limit: 1200 }),
      svc.workouts.listRecentExerciseIds(12),
    ]);
    setAllExercises(catalog);
    setRecentIds(recents);
  }, []);

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setEquipmentFilter('all');
    setMuscleGroupFilter('all');
    setOpenDropdown('none');
    setCreating(false);
    loadData().catch(() => {});
  }, [visible, loadData]);

  const refPrimaryGroup = useMemo<MuscleGroupId | null>(() => {
    if (requiredPrimaryGroup) return requiredPrimaryGroup;
    if (referenceExercise?.primaryMuscles?.length) {
      return getPrimaryMuscleGroup(referenceExercise);
    }
    return null;
  }, [requiredPrimaryGroup, referenceExercise]);

  const filterPredicate = useCallback(
    (ex: Exercise) => {
      if (excludeExerciseId && ex.id === excludeExerciseId) return false;

      if (requiredPattern && requiredPattern !== 'other') {
        if (classifyMovementPattern(ex) !== requiredPattern) return false;
      }
      if (requiredPrimaryGroup) {
        if (getPrimaryMuscleGroup(ex) !== requiredPrimaryGroup) return false;
      }

      if (equipmentFilter !== 'all') {
        const eq = (ex.equipment ?? 'body only').toLowerCase();
        if (eq !== equipmentFilter.toLowerCase()) return false;
      }

      if (muscleGroupFilter !== 'all') {
        const rawList = getRawMusclesForGroup(muscleGroupFilter);
        const primary = (ex.primaryMuscles[0] ?? '').toLowerCase();
        if (!rawList.includes(primary)) return false;
      }

      if (query.trim().length > 0) {
        const q = query.trim().toLowerCase();
        const matchName = ex.name.toLowerCase().includes(q);
        const matchMuscle = getMuscleLabelIt(ex.primaryMuscles[0]).toLowerCase().includes(q);
        const matchEquip = getEquipmentLabelIt(ex.equipment).toLowerCase().includes(q);
        if (!matchName && !matchMuscle && !matchEquip) return false;
      }

      return true;
    },
    [
      excludeExerciseId,
      requiredPattern,
      requiredPrimaryGroup,
      equipmentFilter,
      muscleGroupFilter,
      query,
    ]
  );

  const filtered = useMemo(() => allExercises.filter(filterPredicate), [allExercises, filterPredicate]);

  const suggested = useMemo(() => {
    if (mode !== 'replace' || !refPrimaryGroup) return [];
    const base = filtered.filter((ex) => {
      if (referenceExercise?.id && ex.id === referenceExercise.id) return false;
      return getPrimaryMuscleGroup(ex) === refPrimaryGroup;
    });
    // Priorità a chi condivide anche il pattern motorio
    if (referenceExercise) {
      const refPat = classifyMovementPattern(referenceExercise);
      base.sort((a, b) => {
        const aMatch = classifyMovementPattern(a) === refPat ? 1 : 0;
        const bMatch = classifyMovementPattern(b) === refPat ? 1 : 0;
        return bMatch - aMatch;
      });
    }
    return base.slice(0, 8);
  }, [mode, refPrimaryGroup, filtered, referenceExercise]);

  const recent = useMemo(() => {
    const map = new Map(filtered.map((e) => [e.id, e]));
    const items: Exercise[] = [];
    for (const id of recentIds) {
      const ex = map.get(id);
      if (ex) items.push(ex);
    }
    return items.slice(0, 6);
  }, [filtered, recentIds]);

  const visibleAll = useMemo(() => filtered.slice(0, 80), [filtered]);

  const handleCreate = async () => {
    if (!newName.trim()) {
      Alert.alert('Nome richiesto', 'Inserisci il nome dell’esercizio.');
      return;
    }
    const created = await getServices().exercises.createCustom({
      name: newName.trim(),
      force: null,
      level: 'intermediate',
      mechanic: 'compound',
      equipment: newEquip,
      primaryMuscles: [newMuscle],
      secondaryMuscles: [],
      instructions: [],
      category: 'strength',
      images: [],
    });
    setCreating(false);
    setNewName('');
    onSelect(created);
  };

  const resolvedTitle =
    title ?? (mode === 'replace' ? 'Sostituisci esercizio' : 'Aggiungi esercizio');

  const equipLabel =
    equipmentFilter === 'all'
      ? "Tutta l'attrezzatura"
      : getEquipmentLabelIt(equipmentFilter);

  const muscleLabel =
    muscleGroupFilter === 'all'
      ? 'Tutti i muscoli'
      : MUSCLE_GROUPS.find((g) => g.id === muscleGroupFilter)?.label ?? 'Tutti i muscoli';

  const renderRow = (ex: Exercise, keyPrefix: string) => (
    <Pressable
      key={`${keyPrefix}_${ex.id}`}
      onPress={() => onSelect(ex)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <ExerciseThumbnail exercise={ex} size={46} shape="circle" />
      <View style={styles.rowCenter}>
        <Text style={styles.rowName} numberOfLines={1}>
          {ex.name}
        </Text>
        <Text style={styles.rowMuscle} numberOfLines={1}>
          {getMuscleLabelIt(ex.primaryMuscles[0])}
        </Text>
      </View>
      {onInspectExercise ? (
        <Pressable
          onPress={() => onInspectExercise(ex)}
          style={styles.infoBtn}
          hitSlop={10}
          accessibilityLabel={`Dettagli ${ex.name}`}
        >
          <Info size={19} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </Pressable>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        {/* Header: Annulla | Titolo | Crea */}
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.headerSideBtn} hitSlop={8}>
            <Text style={styles.headerAction}>Annulla</Text>
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {creating ? 'Nuovo esercizio' : resolvedTitle}
          </Text>
          <Pressable
            onPress={() => setCreating((c) => !c)}
            style={[styles.headerSideBtn, { alignItems: 'flex-end' }]}
            hitSlop={8}
          >
            <Text style={[styles.headerAction, { fontWeight: '700' }]}>
              {creating ? 'Indietro' : 'Crea'}
            </Text>
          </Pressable>
        </View>

        {creating ? (
          <ScrollView contentContainerStyle={styles.createBody} keyboardShouldPersistTaps="handled">
            <TextInput
              style={styles.createInput}
              value={newName}
              onChangeText={setNewName}
              placeholder="Nome esercizio"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {MUSCLE_GROUPS.map((g) => (
                <ChipFilter
                  key={g.id}
                  label={g.shortLabel}
                  active={newMuscle === g.rawMuscles[0]}
                  onPress={() => setNewMuscle(g.rawMuscles[0])}
                />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {QUICK_EQUIPMENT_FILTERS.filter((e) => e.id !== 'all').map((eq) => (
                <ChipFilter
                  key={eq.id}
                  label={eq.label}
                  active={newEquip === eq.id}
                  onPress={() => setNewEquip(eq.id)}
                  tone="secondary"
                />
              ))}
            </ScrollView>
            <TactileButton label="Crea e seleziona" onPress={handleCreate} />
          </ScrollView>
        ) : (
          <>
            {/* Search bar */}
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

            {/* Pattern compatibility pill (solo nel convertitore biomeccanico) */}
            {requiredPattern && requiredPattern !== 'other' ? (
              <View style={styles.patternPill}>
                <Text style={styles.patternText}>
                  Solo compatibili: {getMovementPatternLabelIt(requiredPattern)}
                </Text>
              </View>
            ) : null}

            {/* Due pulsanti filtro affiancati */}
            <View style={styles.filterButtons}>
              <Pressable
                onPress={() =>
                  setOpenDropdown((d) => (d === 'equipment' ? 'none' : 'equipment'))
                }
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
                <ChevronDown size={15} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                onPress={() =>
                  setOpenDropdown((d) => (d === 'muscle' ? 'none' : 'muscle'))
                }
                style={[
                  styles.filterBtn,
                  muscleGroupFilter !== 'all' && styles.filterBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterBtnText,
                    muscleGroupFilter !== 'all' && styles.filterBtnTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {muscleLabel}
                </Text>
                <ChevronDown size={15} color={colors.textSecondary} />
              </Pressable>
            </View>

            {openDropdown === 'equipment' ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dropdownRow}
                style={styles.dropdownScroll}
              >
                {QUICK_EQUIPMENT_FILTERS.map((eq) => (
                  <ChipFilter
                    key={eq.id}
                    label={eq.label}
                    active={equipmentFilter === eq.id}
                    onPress={() => {
                      setEquipmentFilter(eq.id);
                      setOpenDropdown('none');
                    }}
                    tone="secondary"
                  />
                ))}
              </ScrollView>
            ) : null}

            {openDropdown === 'muscle' ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dropdownRow}
                style={styles.dropdownScroll}
              >
                <ChipFilter
                  label="Tutti"
                  active={muscleGroupFilter === 'all'}
                  onPress={() => {
                    setMuscleGroupFilter('all');
                    setOpenDropdown('none');
                  }}
                />
                {MUSCLE_GROUPS.map((g) => (
                  <ChipFilter
                    key={g.id}
                    label={g.shortLabel}
                    active={muscleGroupFilter === g.id}
                    onPress={() => {
                      setMuscleGroupFilter(g.id);
                      setOpenDropdown('none');
                    }}
                  />
                ))}
              </ScrollView>
            ) : null}

            <ScrollView
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
            >
              {suggested.length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Esercizi suggeriti</Text>
                  {suggested.map((ex) => renderRow(ex, 'sug'))}
                </View>
              ) : null}

              {recent.length > 0 && !query.trim() ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Esercizi recenti</Text>
                  {recent.map((ex) => renderRow(ex, 'rec'))}
                </View>
              ) : null}

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  Tutti gli esercizi ({filtered.length})
                </Text>
                {visibleAll.length === 0 ? (
                  <Text style={styles.emptyText}>Nessun esercizio compatibile trovato.</Text>
                ) : (
                  visibleAll.map((ex) => renderRow(ex, 'all'))
                )}
              </View>
            </ScrollView>
          </>
        )}
      </SafeAreaView>
    </Modal>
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
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerSideBtn: {
    minWidth: 72,
    minHeight: 36,
    justifyContent: 'center',
  },
  headerAction: {
    fontSize: 15,
    color: colors.secondary,
    fontWeight: '500',
  },
  headerTitle: {
    ...typography.section,
    fontSize: 17,
    flex: 1,
    textAlign: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    borderRadius: radii.control,
    backgroundColor: colors.surface1,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
  },
  patternPill: {
    alignSelf: 'flex-start',
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    backgroundColor: colors.secondaryMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  patternText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.secondary,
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
    minHeight: 40,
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
  dropdownScroll: {
    maxHeight: 44,
    flexGrow: 0,
    marginBottom: spacing.xs,
  },
  dropdownRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs + 2,
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
  section: {
    gap: 2,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    minHeight: 62,
  },
  rowPressed: {
    opacity: 0.72,
  },
  rowCenter: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  rowMuscle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  infoBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: colors.textMuted,
    paddingVertical: spacing.md,
  },
  createBody: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  createInput: {
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontSize: 15,
  },
  chipRow: {
    gap: spacing.xs + 2,
  },
});
