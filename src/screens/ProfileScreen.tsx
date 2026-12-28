import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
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
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  ArrowLeftRight,
  BookOpen,
  ChevronRight,
  FileSpreadsheet,
  KeyRound,
  ScanLine,
  Settings,
  Trash2,
  TrendingUp,
} from 'lucide-react-native';
import { getServices } from '../services';
import {
  computeMuscleProgression,
  computePeriodComparisonStats,
  computeRadarMuscleDistribution,
  type HistoricalSetEntry,
  type MuscleProgressionRow,
  type ProgressionWindowMonths,
} from '../services/analytics/progressionEngine';
import { importHevyCsvToDatabase } from '../services/import/hevyCsvImporter';
import type { BiologicalSex, Exercise, FitnessGoal, UserProfile, WorkoutSession } from '../types/models';
import { getFitnessGoalLabelIt } from '../services/biomechanics/biomechanicsEngine';
import { formatDurationHuman } from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { EmptyState } from '../components/ui/EmptyState';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MuscleRadarChart } from '../components/charts/MuscleRadarChart';
import { ProgressionBreakdownModal } from '../components/analytics/ProgressionBreakdownModal';
import { SessionSummaryCard } from '../components/workout/SessionSummaryCard';
import { useToast } from '../components/ui/Toast';
import { useConfirm } from '../components/ui/ConfirmDialog';
import type { RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

const RANGE_OPTIONS: Array<{ label: string; days: number | null }> = [
  { label: '7g', days: 7 },
  { label: '30g', days: 30 },
  { label: '90g', days: 90 },
  { label: 'Tutto', days: null },
];

const PROG_WINDOWS: Array<{ label: string; months: ProgressionWindowMonths }> = [
  { label: '1M', months: 1 },
  { label: '3M', months: 3 },
  { label: '6M', months: 6 },
  { label: '12M', months: 12 },
];

function formatVolumeCompact(kg: number): string {
  const abs = Math.abs(kg);
  if (abs >= 1000) {
    return `${(kg / 1000).toFixed(abs >= 10000 ? 0 : 1)}k kg`;
  }
  return `${Math.round(kg)} kg`;
}

function DeltaLabel({ value, format }: { value: number | null; format: (v: number) => string }) {
  if (value == null || value === 0) return null;
  const up = value > 0;
  return (
    <Text style={[styles.deltaText, { color: up ? colors.accent : colors.danger }]}>
      {up ? '↑ ' : '↓ '}
      {format(Math.abs(value))}
    </Text>
  );
}

export function ProfileScreen() {
  const nav = useNavigation<RootNav>();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [section, setSection] = useState<'stats' | 'log' | 'settings'>('stats');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [allSets, setAllSets] = useState<HistoricalSetEntry[]>([]);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());
  const [rangeDays, setRangeDays] = useState<number | null>(30);
  const [progMonths, setProgMonths] = useState<ProgressionWindowMonths>(3);
  const [selectedProgRow, setSelectedProgRow] = useState<MuscleProgressionRow | null>(null);
  const [gymDraft, setGymDraft] = useState('');
  const [goalDraft, setGoalDraft] = useState<FitnessGoal>('hypertrophy');
  const [sexDraft, setSexDraft] = useState<BiologicalSex>('male');
  const [heightDraft, setHeightDraft] = useState('');
  const [savingGym, setSavingGym] = useState(false);
  const [importing, setImporting] = useState(false);
  const autoPickedRangeRef = useRef(false);

  const load = useCallback(async () => {
    const svc = getServices();
    const [prof, recentSessions, sets, catalog] = await Promise.all([
      svc.profile.getProfile(),
      svc.workouts.listRecentSessions(500),
      svc.workouts.getAllCompletedSetsWithDate(),
      svc.exercises.search({ limit: 2000 }),
    ]);
    const map = new Map<string, Exercise>();
    for (const e of catalog) map.set(e.id, e);
    setProfile(prof);
    setGymDraft(prof.defaultGymName ?? '');
    setGoalDraft(prof.fitnessGoal);
    setSexDraft(prof.sex);
    setHeightDraft(prof.heightCm != null ? String(prof.heightCm) : '');
    setSessions(recentSessions);
    setAllSets(sets);
    setExerciseMap(map);

    if (!autoPickedRangeRef.current && recentSessions.length > 0) {
      autoPickedRangeRef.current = true;
      const s30 = computePeriodComparisonStats(recentSessions, 30);
      if (s30.workouts === 0) {
        const s90 = computePeriodComparisonStats(recentSessions, 90);
        setRangeDays(s90.workouts > 0 ? 90 : null);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const radarData = useMemo(
    () => computeRadarMuscleDistribution(allSets, exerciseMap, rangeDays),
    [allSets, exerciseMap, rangeDays]
  );

  const periodStats = useMemo(
    () => computePeriodComparisonStats(sessions, rangeDays),
    [sessions, rangeDays]
  );

  const progressionRows = useMemo(
    () => computeMuscleProgression(allSets, exerciseMap, progMonths),
    [allSets, exerciseMap, progMonths]
  );

  const handleImportHevy = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const fileUri = picked.assets[0].uri;

      setImporting(true);
      const csvText = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      const svc = getServices();
      const summary = await importHevyCsvToDatabase(
        csvText,
        {
          getAllExercises: () => svc.exercises.search({ limit: 2000 }),
          createCustomExercise: (input) => svc.exercises.createCustom(input),
          importSessionsBulk: (list) => svc.workouts.importSessionsBulk(list),
        },
        { defaultGymName: profile?.defaultGymName }
      );

      await load();
      const dupMsg =
        summary.workoutsSkippedDuplicates > 0
          ? ` (${summary.workoutsSkippedDuplicates} duplicati saltati)`
          : '';
      showToast({
        title: `Importati ${summary.workoutsImported} allenamenti`,
        subtitle: `${summary.setsImported} serie · ${summary.exercisesCreated} nuovi esercizi${dupMsg}`,
      });
    } catch (e) {
      showToast({
        title: 'Errore importazione Hevy',
        subtitle: e instanceof Error ? e.message : 'File CSV non valido.',
        type: 'error',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleSaveGym = async () => {
    setSavingGym(true);
    try {
      const h = parseFloat(heightDraft.replace(',', '.'));
      const updated = await getServices().profile.updateProfile({
        defaultGymName: gymDraft,
        fitnessGoal: goalDraft,
        sex: sexDraft,
        heightCm: Number.isFinite(h) && h > 100 && h < 250 ? h : null,
      });
      setProfile(updated);
      showToast({ title: 'Profilo aggiornato' });
    } finally {
      setSavingGym(false);
    }
  };

  const handleResetHevy = async () => {
    const ok = await confirm({
      title: 'Elimina log importati da Hevy',
      message: 'Gli allenamenti registrati manualmente resteranno intatti.',
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    const deleted = await getServices().workouts.deleteHevyImportedSessions();
    autoPickedRangeRef.current = false;
    await load();
    showToast({ title: `Eliminate ${deleted} sessioni Hevy`, type: 'info' });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Header Profilo */}
      <View style={styles.header}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarInitial}>
            {(profile?.displayName?.[0] ?? 'A').toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={styles.name}>{profile?.displayName ?? 'Atleta'}</Text>
          <Text style={styles.username}>@{profile?.username ?? 'atleta_iron'}</Text>
        </View>
        <Pressable
          onPress={() => nav.navigate('Settings')}
          style={styles.iconBtn}
          accessibilityLabel="Impostazioni"
        >
          <Settings size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      {/* Switch 3 sezioni: Statistiche | Log | Impostazioni */}
      <View style={styles.segment}>
        {(
          [
            { key: 'stats', label: 'Statistiche' },
            { key: 'log', label: 'Log' },
            { key: 'settings', label: 'Impostazioni' },
          ] as const
        ).map((tab) => (
          <Pressable
            key={tab.key}
            onPress={() => setSection(tab.key)}
            style={[styles.segBtn, section === tab.key && styles.segBtnActive]}
          >
            <Text style={[styles.segText, section === tab.key && styles.segTextActive]}>
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {section === 'stats' ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Radar distribuzione dei muscoli */}
          <SurfaceCard style={styles.card}>
            <Text style={styles.cardTitle}>Distribuzione dei muscoli</Text>
            <View style={styles.switchRow}>
              {RANGE_OPTIONS.map((r) => (
                <Pressable
                  key={r.label}
                  onPress={() => setRangeDays(r.days)}
                  style={[styles.swBtn, rangeDays === r.days && styles.swBtnActive]}
                >
                  <Text style={[styles.swText, rangeDays === r.days && styles.swTextActive]}>
                    {r.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <MuscleRadarChart data={radarData} showPrevious={rangeDays != null} />
          </SurfaceCard>

          {/* Griglia 2x2 statistiche con variazione vs periodo precedente */}
          <View style={styles.grid2x2}>
            <SurfaceCard style={styles.kpiTile}>
              <Text style={styles.kpiLbl}>Allenamenti</Text>
              <Text style={styles.kpiVal}>{periodStats.workouts}</Text>
              <DeltaLabel
                value={periodStats.deltaWorkouts}
                format={(v) => `${Math.round(v)}`}
              />
            </SurfaceCard>
            <SurfaceCard style={styles.kpiTile}>
              <Text style={styles.kpiLbl}>Durata</Text>
              <Text style={styles.kpiVal}>
                {formatDurationHuman(periodStats.durationSec)}
              </Text>
              <DeltaLabel
                value={periodStats.deltaDurationSec}
                format={(v) => formatDurationHuman(v)}
              />
            </SurfaceCard>
            <SurfaceCard style={styles.kpiTile}>
              <Text style={styles.kpiLbl}>Volume</Text>
              <Text style={styles.kpiVal}>
                {formatVolumeCompact(periodStats.volumeKg)}
              </Text>
              <DeltaLabel
                value={periodStats.deltaVolumeKg}
                format={(v) => formatVolumeCompact(v)}
              />
            </SurfaceCard>
            <SurfaceCard style={styles.kpiTile}>
              <Text style={styles.kpiLbl}>Serie</Text>
              <Text style={styles.kpiVal}>{periodStats.sets}</Text>
              <DeltaLabel
                value={periodStats.deltaSets}
                format={(v) => `${Math.round(v)}`}
              />
            </SurfaceCard>
          </View>

          {/* Progressione 1RM (solo distretto primario, media mobile) */}
          <SurfaceCard style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>Progressi forza (1RM)</Text>
              <TrendingUp size={17} color={colors.accent} />
            </View>
            <View style={styles.switchRow}>
              {PROG_WINDOWS.map((w) => (
                <Pressable
                  key={w.label}
                  onPress={() => setProgMonths(w.months)}
                  style={[styles.swBtn, progMonths === w.months && styles.swBtnActive]}
                >
                  <Text style={[styles.swText, progMonths === w.months && styles.swTextActive]}>
                    {w.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {progressionRows.length === 0 ? (
              <Text style={styles.emptySmall}>
                Nessun distretto con almeno 2 sedute nel periodo.
              </Text>
            ) : (
              progressionRows.map((row) => (
                <Pressable
                  key={row.group}
                  onPress={() => setSelectedProgRow(row)}
                  style={({ pressed }) => [styles.progRow, pressed && { opacity: 0.72 }]}
                >
                  <View style={[styles.dot, { backgroundColor: row.color }]} />
                  <Text style={styles.progName}>{row.label}</Text>
                  <Text
                    style={[
                      styles.progPct,
                      { color: row.deltaPct >= 0 ? colors.accent : colors.danger },
                    ]}
                  >
                    {row.deltaPct >= 0 ? '+' : ''}
                    {row.deltaPct.toFixed(1)}%
                  </Text>
                  <ChevronRight size={15} color={colors.textMuted} />
                </Pressable>
              ))
            )}
          </SurfaceCard>

          {/* Accessi rapidi Esercizi & Biomeccanica */}
          <View style={styles.menuCard}>
            <Pressable
              onPress={() => nav.navigate('ExercisesLibrary')}
              style={styles.menuRow}
            >
              <BookOpen size={18} color={colors.textPrimary} />
              <Text style={styles.menuText}>Libreria esercizi</Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </Pressable>
            <View style={styles.menuSep} />
            <Pressable
              onPress={() => nav.navigate('LoadConverter')}
              style={styles.menuRow}
            >
              <ArrowLeftRight size={18} color={colors.secondary} />
              <Text style={styles.menuText}>Convertitore biomeccanico</Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </Pressable>
            <View style={styles.menuSep} />
            <Pressable
              onPress={() => nav.navigate('MachineScanner')}
              style={styles.menuRow}
            >
              <ScanLine size={18} color={colors.accent} />
              <Text style={styles.menuText}>Scanner macchinario</Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        </ScrollView>
      ) : section === 'log' ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {sessions.length === 0 ? (
            <EmptyState
              icon={<FileSpreadsheet size={22} color={colors.textSecondary} />}
              title="Nessun allenamento nel log"
              description="Completa una sessione o importa i tuoi dati da Hevy."
              actionLabel="Importa da Hevy (CSV)"
              onAction={handleImportHevy}
            />
          ) : (
            sessions.map((sess) => (
              <SessionSummaryCard
                key={sess.id}
                session={sess}
                exerciseMap={exerciseMap}
                onPressHeader={() =>
                  nav.navigate('WorkoutDetail', { sessionId: sess.id, session: sess })
                }
              />
            ))
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <SurfaceCard style={styles.card}>
            <Text style={styles.cardTitle}>Obiettivo e Dati</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
              {(['hypertrophy', 'aesthetics', 'strength', 'recomp', 'longevity'] as FitnessGoal[]).map((g) => (
                <ChipFilter
                  key={g}
                  label={getFitnessGoalLabelIt(g)}
                  active={goalDraft === g}
                  onPress={() => setGoalDraft(g)}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.xs + 2 }}>
              {(
                [
                  { id: 'male', label: 'Uomo' },
                  { id: 'female', label: 'Donna' },
                  { id: 'other', label: 'Altro' },
                ] as const
              ).map((s) => (
                <ChipFilter
                  key={s.id}
                  label={s.label}
                  active={sexDraft === s.id}
                  onPress={() => setSexDraft(s.id)}
                  tone="secondary"
                />
              ))}
            </View>
            <View style={styles.gymInputRow}>
              <TextInput
                style={[styles.gymInput, { width: 112, flex: 0 }]}
                value={heightDraft}
                onChangeText={setHeightDraft}
                keyboardType="numeric"
                placeholder="Altezza cm"
                placeholderTextColor={colors.textMuted}
              />
              <TextInput
                style={styles.gymInput}
                value={gymDraft}
                onChangeText={setGymDraft}
                placeholder="Palestra (McFIT)"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <TactileButton
              label="Salva profilo"
              compact
              loading={savingGym}
              onPress={handleSaveGym}
            />
          </SurfaceCard>

          <SurfaceCard style={styles.card}>
            <View style={styles.rowIcon}>
              <FileSpreadsheet size={18} color={colors.accent} />
              <Text style={styles.cardTitle}>Importa da Hevy (CSV)</Text>
            </View>
            <TactileButton
              label={importing ? 'Importazione in corso...' : 'Seleziona file CSV'}
              loading={importing}
              onPress={handleImportHevy}
              icon={<FileSpreadsheet size={17} color={colors.onAccent} />}
            />
            <TactileButton
              label="Elimina log importati da Hevy"
              variant="danger"
              compact
              onPress={handleResetHevy}
              icon={<Trash2 size={15} color={colors.danger} />}
            />
          </SurfaceCard>

          <View style={styles.menuCard}>
            <Pressable onPress={() => nav.navigate('Settings')} style={styles.menuRow}>
              <KeyRound size={18} color={colors.secondary} />
              <Text style={styles.menuText}>API Key Gemini / OpenAI</Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </Pressable>
            <View style={styles.menuSep} />
            <Pressable onPress={() => nav.navigate('Settings')} style={styles.menuRow}>
              <Settings size={18} color={colors.textPrimary} />
              <Text style={styles.menuText}>Obiettivi, profilo e preferenze</Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </Pressable>
            <View style={styles.menuSep} />
            <Pressable onPress={() => nav.navigate('ExercisesLibrary')} style={styles.menuRow}>
              <BookOpen size={18} color={colors.textPrimary} />
              <Text style={styles.menuText}>Libreria esercizi</Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        </ScrollView>
      )}

      <ProgressionBreakdownModal
        row={selectedProgRow}
        windowLabel={`${progMonths}M`}
        onClose={() => setSelectedProgRow(null)}
        onPressExercise={(exerciseId) => {
          setSelectedProgRow(null);
          nav.navigate('ExerciseDetail', { exerciseId });
        }}
      />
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
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.accent,
  },
  name: {
    ...typography.title,
    fontSize: 20,
  },
  username: {
    fontSize: 13,
    color: colors.textMuted,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginVertical: spacing.sm,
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
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  card: {
    gap: spacing.md,
  },
  cardTitle: {
    ...typography.section,
    fontSize: 17,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  switchRow: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: radii.control,
    padding: 3,
    gap: 3,
  },
  swBtn: {
    flex: 1,
    minHeight: 34,
    borderRadius: radii.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swBtnActive: {
    backgroundColor: colors.surface3,
  },
  swText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  swTextActive: {
    color: colors.textPrimary,
  },
  grid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiTile: {
    width: '48.6%',
    padding: spacing.md + 2,
    gap: 3,
  },
  kpiLbl: {
    fontSize: 12,
    color: colors.textMuted,
  },
  kpiVal: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  deltaText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  emptySmall: {
    fontSize: 13,
    color: colors.textMuted,
  },
  progRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  progName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  progPct: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  menuCard: {
    backgroundColor: colors.surface1,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 54,
  },
  menuText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  menuSep: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  gymInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  gymInput: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    fontSize: 14,
  },
});
