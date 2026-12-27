import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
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
  ChevronRight,
  Plus,
  ScanLine,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { getServices } from '../services';
import {
  analyzeForceCurve,
  getResistanceTypeLabel,
} from '../services/biomechanics/biomechanicsEngine';
import type { ExerciseBaseline } from '../services/analytics/progressionEngine';
import type { BiomechanicsProfile, Exercise } from '../types/models';
import {
  MUSCLE_GROUPS,
  QUICK_EQUIPMENT_FILTERS,
  getEquipmentLabelIt,
  getMuscleGroupMeta,
  getMuscleLabelIt,
  getPrimaryMuscleGroup,
  getRawMusclesForGroup,
  type MuscleGroupId,
} from '../utils/muscles';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { EmptyState } from '../components/ui/EmptyState';
import { ExerciseThumbnail } from '../components/exercises/ExerciseThumbnail';
import type { RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function ExercisesScreen() {
  const nav = useNavigation<RootNav>();
  const [tab, setTab] = useState<'library' | 'bio'>('library');

  // Library state
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<MuscleGroupId | 'all'>('all');
  const [equipment, setEquipment] = useState('all');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [summaryMap, setSummaryMap] = useState<Record<string, ExerciseBaseline>>({});
  const [totalCount, setTotalCount] = useState(0);

  // Biomechanics profiles state
  const [profiles, setProfiles] = useState<BiomechanicsProfile[]>([]);

  // Custom exercise modal
  const [createOpen, setCreateOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('lats');
  const [customEquip, setCustomEquip] = useState('machine');
  const [customInstr, setCustomInstr] = useState('');

  const loadMeta = useCallback(async () => {
    const svc = getServices();
    const [cnt, bios, map] = await Promise.all([
      svc.exercises.count(),
      svc.biomechanics.listProfiles(),
      svc.workouts.getExerciseSummaryMap(),
    ]);
    setTotalCount(cnt);
    setProfiles(bios);
    setSummaryMap(map);
  }, []);

  const loadExercises = useCallback(async () => {
    const list = await getServices().exercises.search({
      query,
      muscles: groupFilter === 'all' ? undefined : getRawMusclesForGroup(groupFilter),
      equipment,
      limit: 120,
    });
    setExercises(list);
  }, [query, groupFilter, equipment]);

  useFocusEffect(
    useCallback(() => {
      loadMeta().catch(() => {});
      loadExercises().catch(() => {});
    }, [loadMeta, loadExercises])
  );

  useEffect(() => {
    loadExercises().catch(() => {});
  }, [loadExercises]);

  const handleCreateCustom = async () => {
    if (!customName.trim()) {
      Alert.alert('Nome richiesto', 'Inserisci il nome dell’esercizio.');
      return;
    }
    await getServices().exercises.createCustom({
      name: customName.trim(),
      force: null,
      level: 'intermediate',
      mechanic: 'compound',
      equipment: customEquip.trim() || 'other',
      primaryMuscles: [customMuscle.trim() || 'other'],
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
    loadExercises();
  };

  const handleDeleteProfile = (p: BiomechanicsProfile) => {
    Alert.alert('Elimina profilo', `Rimuovere "${p.name}"?`, [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: async () => {
          await getServices().biomechanics.deleteProfile(p.id);
          loadMeta();
        },
      },
    ]);
  };

  const hasFilters = groupFilter !== 'all' || equipment !== 'all' || query.trim().length > 0;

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

      {/* Switch pulito Libreria / Leve */}
      <View style={styles.segment}>
        <Pressable
          onPress={() => setTab('library')}
          style={[styles.segBtn, tab === 'library' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, tab === 'library' && styles.segTextActive]}>
            Libreria ({totalCount})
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
              placeholder="Cerca panca, row, squat..."
              placeholderTextColor={colors.textMuted}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <X size={16} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {/* Filtri distretto muscolare in italiano */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
            style={styles.filterScroll}
          >
            <ChipFilter
              label="Tutti"
              active={groupFilter === 'all'}
              onPress={() => setGroupFilter('all')}
            />
            {MUSCLE_GROUPS.map((g) => (
              <ChipFilter
                key={g.id}
                label={g.shortLabel}
                active={groupFilter === g.id}
                onPress={() => setGroupFilter(g.id)}
              />
            ))}
          </ScrollView>

          {/* Filtri attrezzatura in italiano */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
            style={styles.filterScroll}
          >
            {QUICK_EQUIPMENT_FILTERS.map((eq) => (
              <ChipFilter
                key={eq.id}
                label={eq.label}
                active={equipment === eq.id}
                onPress={() => setEquipment(eq.id)}
                tone="secondary"
              />
            ))}
          </ScrollView>

          <View style={styles.countRow}>
            <Text style={styles.countText}>
              {exercises.length} risultati{exercises.length >= 120 ? ' (primi 120)' : ''}
            </Text>
            {hasFilters ? (
              <Pressable
                onPress={() => {
                  setQuery('');
                  setGroupFilter('all');
                  setEquipment('all');
                }}
                hitSlop={8}
              >
                <Text style={styles.resetText}>Azzera filtri</Text>
              </Pressable>
            ) : null}
          </View>

          {/* Lista pulita con foto reale + icona muscolo fallback */}
          <FlatList
            data={exercises}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            renderItem={({ item }) => {
              const baseline = summaryMap[item.id];
              const groupMeta = getMuscleGroupMeta(getPrimaryMuscleGroup(item));
              return (
                <Pressable
                  onPress={() =>
                    nav.navigate('ExerciseDetail', { exerciseId: item.id, exercise: item })
                  }
                  style={({ pressed }) => [styles.exRow, pressed && styles.exRowPressed]}
                >
                  <ExerciseThumbnail exercise={item} size={58} borderRadius={12} />
                  <View style={styles.exInfo}>
                    <Text style={styles.exName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <View style={styles.exMetaRow}>
                      <Text style={[styles.muscleTag, { color: groupMeta.color }]}>
                        {getMuscleLabelIt(item.primaryMuscles[0])}
                      </Text>
                      <Text style={styles.dotSep}>·</Text>
                      <Text style={styles.exMeta}>
                        {getEquipmentLabelIt(item.equipment)}
                      </Text>
                      {item.isCustom ? (
                        <>
                          <Text style={styles.dotSep}>·</Text>
                          <Text style={styles.customTxt}>Personale</Text>
                        </>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.exRight}>
                    {baseline?.bestE1RM ? (
                      <View style={styles.prPill}>
                        <Text style={styles.prPillVal}>{baseline.bestE1RM}</Text>
                        <Text style={styles.prPillLbl}>1RM</Text>
                      </View>
                    ) : null}
                    <ChevronRight size={18} color={colors.textMuted} />
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon={<Search size={20} color={colors.textSecondary} />}
                title="Nessun esercizio trovato"
                description="Prova un altro distretto o crea un esercizio personalizzato."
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
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                {MUSCLE_GROUPS.map((g) => (
                  <ChipFilter
                    key={g.id}
                    label={g.shortLabel}
                    active={customMuscle === g.rawMuscles[0]}
                    onPress={() => setCustomMuscle(g.rawMuscles[0])}
                  />
                ))}
              </ScrollView>
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Attrezzatura</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                {QUICK_EQUIPMENT_FILTERS.filter((e) => e.id !== 'all').map((eq) => (
                  <ChipFilter
                    key={eq.id}
                    label={eq.label}
                    active={customEquip === eq.id}
                    onPress={() => setCustomEquip(eq.id)}
                    tone="secondary"
                  />
                ))}
              </ScrollView>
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
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    borderRadius: radii.control,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
  },
  filterScroll: {
    maxHeight: 42,
    flexGrow: 0,
    marginBottom: spacing.xs,
  },
  filterRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs + 2,
    alignItems: 'center',
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs + 2,
  },
  countText: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  resetText: {
    fontSize: 12,
    color: colors.accent,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 70,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
    minHeight: 74,
  },
  exRowPressed: {
    opacity: 0.72,
  },
  exInfo: {
    flex: 1,
    gap: 4,
  },
  exName: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  exMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  muscleTag: {
    fontSize: 12,
    fontWeight: '600',
  },
  dotSep: {
    fontSize: 12,
    color: colors.textMuted,
  },
  exMeta: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  customTxt: {
    fontSize: 12,
    color: colors.accent,
    fontWeight: '500',
  },
  exRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  prPill: {
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.surface1,
  },
  prPillVal: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  prPillLbl: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.textMuted,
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
    gap: spacing.md,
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
});
