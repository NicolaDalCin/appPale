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
import type { BiomechanicsProfile, Exercise } from '../types/models';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import { EmptyState } from '../components/ui/EmptyState';
import type { RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function ExercisesScreen() {
  const nav = useNavigation<RootNav>();
  const [tab, setTab] = useState<'library' | 'bio'>('library');

  // Library state
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('all');
  const [equipment, setEquipment] = useState('all');
  const [muscles, setMuscles] = useState<string[]>([]);
  const [equipOptions, setEquipOptions] = useState<string[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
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
    const [opts, cnt, bios] = await Promise.all([
      svc.exercises.getFilterOptions(),
      svc.exercises.count(),
      svc.biomechanics.listProfiles(),
    ]);
    setMuscles(opts.muscles);
    setEquipOptions(opts.equipment);
    setTotalCount(cnt);
    setProfiles(bios);
  }, []);

  const loadExercises = useCallback(async () => {
    const list = await getServices().exercises.search({
      query,
      muscle,
      equipment,
      limit: 80,
    });
    setExercises(list);
  }, [query, muscle, equipment]);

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
      Alert.alert('Nome richiesto', 'Inserisci il nome dell’esercizio personalizzato.');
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View>
          <MonoLabel color={colors.accent}>OFFLINE DB · {totalCount} Esercizi</MonoLabel>
          <Text style={styles.title}>Esercizi & Leve</Text>
        </View>
        {tab === 'library' ? (
          <Pressable
            onPress={() => setCreateOpen(true)}
            style={styles.addBtn}
            accessibilityLabel="Crea esercizio personalizzato"
          >
            <Plus size={20} color={colors.textPrimary} />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => nav.navigate('MachineScanner')}
            style={[styles.addBtn, { borderColor: colors.accentBorder, backgroundColor: colors.accentMuted }]}
            accessibilityLabel="Scansiona macchinario"
          >
            <ScanLine size={20} color={colors.accent} />
          </Pressable>
        )}
      </View>

      {/* Segmented sub-tabs */}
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
              placeholder="Cerca esercizio, muscolo o attrezzo..."
              placeholderTextColor={colors.textMuted}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <X size={16} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
            style={styles.filterScroll}
          >
            <ChipFilter label="Tutti i muscoli" active={muscle === 'all'} onPress={() => setMuscle('all')} />
            {muscles.slice(0, 14).map((m) => (
              <ChipFilter key={m} label={m} active={muscle === m} onPress={() => setMuscle(m)} />
            ))}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
            style={styles.filterScroll}
          >
            <ChipFilter
              label="Ogni attrezzatura"
              active={equipment === 'all'}
              onPress={() => setEquipment('all')}
              tone="secondary"
            />
            {equipOptions.slice(0, 10).map((eq) => (
              <ChipFilter
                key={eq}
                label={eq}
                active={equipment === eq}
                onPress={() => setEquipment(eq)}
                tone="secondary"
              />
            ))}
          </ScrollView>

          <FlatList
            data={exercises}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => nav.navigate('ExerciseDetail', { exerciseId: item.id, exercise: item })}
                style={styles.exRow}
              >
                <View style={styles.exInfo}>
                  <View style={styles.exTitleLine}>
                    <Text style={styles.exName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.isCustom ? (
                      <View style={styles.customBadge}>
                        <Text style={styles.customBadgeText}>CUSTOM</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.exMeta} numberOfLines={1}>
                    {item.primaryMuscles.join(', ')} · {item.equipment ?? 'body only'} · {item.level}
                  </Text>
                </View>
                <ChevronRight size={18} color={colors.textMuted} />
              </Pressable>
            )}
            ListEmptyComponent={
              <EmptyState
                icon={<Search size={20} color={colors.textSecondary} />}
                title="Nessun esercizio trovato"
                description="Prova a cambiare parola chiave o filtri, oppure crea un esercizio personalizzato."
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
              label="Scanner AI Macchinario"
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
                    <View style={styles.metricPill}>
                      <MonoLabel>PICCO / 10 KG</MonoLabel>
                      <Text style={styles.metricPillVal}>{norm.peakForceN.toFixed(1)} N</Text>
                    </View>
                    <View style={styles.metricPill}>
                      <MonoLabel>LAVORO (W)</MonoLabel>
                      <Text style={[styles.metricPillVal, { color: colors.accent }]}>
                        {norm.workPerRepJ.toFixed(1)} J
                      </Text>
                    </View>
                    <View style={styles.metricPill}>
                      <MonoLabel>POTENZA</MonoLabel>
                      <Text style={[styles.metricPillVal, { color: colors.secondary }]}>
                        {norm.avgPowerW.toFixed(1)} W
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
            <Pressable onPress={() => setCreateOpen(false)} style={styles.addBtn}>
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <View style={styles.field}>
              <MonoLabel>NOME ESERCIZIO</MonoLabel>
              <TextInput
                style={styles.input}
                value={customName}
                onChangeText={setCustomName}
                placeholder="Es. Row Convergente Palestra X"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={styles.field}>
              <MonoLabel>MUSCOLO PRIMARIO</MonoLabel>
              <TextInput
                style={styles.input}
                value={customMuscle}
                onChangeText={setCustomMuscle}
                placeholder="Es. lats, chest, quadriceps"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.field}>
              <MonoLabel>ATTREZZATURA</MonoLabel>
              <TextInput
                style={styles.input}
                value={customEquip}
                onChangeText={setCustomEquip}
                placeholder="Es. machine, cable, barbell"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.field}>
              <MonoLabel>ISTRUZIONI (UNA PER RIGA)</MonoLabel>
              <TextInput
                style={[styles.input, { minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }]}
                value={customInstr}
                onChangeText={setCustomInstr}
                placeholder="Imposta il sedile...\nEsegui la trazione controllando la fase eccentrica..."
                placeholderTextColor={colors.textMuted}
                multiline
              />
            </View>
            <TactileButton label="Salva nel Database Locale" onPress={handleCreateCustom} />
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
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: {
    ...typography.display,
    fontSize: 28,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: radii.control,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.sm,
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
    gap: spacing.sm,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    borderRadius: radii.control,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
  },
  filterScroll: {
    maxHeight: 44,
    flexGrow: 0,
  },
  filterRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface1,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    minHeight: 62,
    gap: spacing.sm,
  },
  exInfo: {
    flex: 1,
    gap: 3,
  },
  exTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  exName: {
    ...typography.bodyMedium,
    flexShrink: 1,
  },
  customBadge: {
    backgroundColor: colors.accentMuted,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  customBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.accent,
  },
  exMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    textTransform: 'capitalize',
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
    fontSize: 12,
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
    gap: spacing.sm,
  },
  metricPill: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: 2,
  },
  metricPillVal: {
    fontSize: 15,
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
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  field: {
    gap: spacing.xs,
  },
  input: {
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontSize: 15,
  },
});
