import React, { useCallback, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import {
  Activity,
  Flame,
  History,
  Pencil,
  Plus,
  Trash2,
  Trophy,
  X,
} from 'lucide-react-native';
import { getServices } from '../services';
import {
  computeExerciseAnalytics,
  computeExerciseDeltaSummary,
  detectPerformanceAnomaly,
  estimateE1RM,
  type AnomalyCheckResult,
  type ExerciseAnalytics,
  type ExerciseSessionLog,
  type HistoricalSetEntry,
} from '../services/analytics/progressionEngine';
import { EXERCISE_IMAGE_BASE_URL, type Exercise } from '../types/models';
import {
  ALL_RAW_MUSCLES,
  EQUIPMENT_FILTER_CARDS,
  getEquipmentLabelIt,
  getLevelLabelIt,
  getMuscleGroupMeta,
  getMuscleLabelIt,
  getPrimaryMuscleGroup,
} from '../utils/muscles';
import {
  classifyMovementPattern,
  getMovementPatternLabelIt,
  type MovementPattern,
} from '../utils/movementPattern';
import { formatItalianDate, formatShortDate } from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { EmptyState } from '../components/ui/EmptyState';
import { ChipFilter } from '../components/ui/ChipFilter';
import { TrendLineChart } from '../components/charts/TrendLineChart';
import { MuscleIconSvg } from '../components/exercises/ExerciseThumbnail';
import { AnomalyCheckModal } from '../components/workout/AnomalyCheckModal';
import { useToast } from '../components/ui/Toast';
import { useConfirm } from '../components/ui/ConfirmDialog';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'ExerciseDetail'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

type ChartMetric = 'e1rm' | 'weight' | 'volume';

interface EditableSetRow {
  id?: string;
  weightText: string;
  repsText: string;
  rpe: number | null;
  isFailure: boolean;
}

const MOVEMENT_PATTERNS: MovementPattern[] = [
  'horizontal_push',
  'incline_push',
  'decline_push',
  'chest_isolation',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
  'squat',
  'lunge',
  'hinge',
  'leg_extension',
  'leg_curl',
  'calf',
  'isolation_shoulders',
  'isolation_biceps',
  'isolation_triceps',
  'core',
];

function roundHalf(val: number): number {
  return Math.round(val * 20) / 20;
}

function formatScaledWeight(raw: string, factor: number): string {
  const num = parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return raw;
  const scaled = roundHalf(num * factor);
  return Number.isInteger(scaled) ? String(scaled) : String(Math.round(scaled * 100) / 100);
}

export function ExerciseDetailScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [exercise, setExercise] = useState<Exercise | null>(route.params.exercise ?? null);
  const [historySets, setHistorySets] = useState<HistoricalSetEntry[]>([]);
  const [analytics, setAnalytics] = useState<ExerciseAnalytics | null>(null);
  const [gymFilter, setGymFilter] = useState<string>('auto');
  const [anomaly, setAnomaly] = useState<AnomalyCheckResult | null>(null);
  const [anomalySessionId, setAnomalySessionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'progress' | 'info'>('progress');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('e1rm');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [imgFailed, setImgFailed] = useState<Record<number, boolean>>({});

  // Quick edit session modal
  const [editingSess, setEditingSess] = useState<ExerciseSessionLog | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editGymName, setEditGymName] = useState('');
  const [editExclude1RM, setEditExclude1RM] = useState(false);
  const [editSets, setEditSets] = useState<EditableSetRow[]>([]);
  const [savingLog, setSavingLog] = useState(false);

  // Edit custom exercise modal
  const [editExOpen, setEditExOpen] = useState(false);
  const [exNameDraft, setExNameDraft] = useState('');
  const [exPrimaryDraft, setExPrimaryDraft] = useState('shoulders');
  const [exSecondaryDraft, setExSecondaryDraft] = useState<string[]>([]);
  const [exEquipDraft, setExEquipDraft] = useState('machine');
  const [exPatternDraft, setExPatternDraft] = useState<MovementPattern>('horizontal_push');
  const [savingEx, setSavingEx] = useState(false);

  const load = useCallback(async () => {
    const svc = getServices();
    const [ex, hist] = await Promise.all([
      svc.exercises.getById(route.params.exerciseId),
      svc.workouts.getExerciseHistorySets(route.params.exerciseId),
    ]);
    if (ex) setExercise(ex);
    setHistorySets(hist);
    const nextAnalytics = computeExerciseAnalytics(route.params.exerciseId, hist);
    setAnalytics(nextAnalytics);
    setSelectedIdx((prev) => {
      if (nextAnalytics.sessionsChronological.length === 0) return null;
      if (prev == null) return nextAnalytics.sessionsChronological.length - 1;
      return Math.min(prev, nextAnalytics.sessionsChronological.length - 1);
    });
  }, [route.params.exerciseId]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const availableGyms = useMemo(() => {
    const set = new Set<string>();
    for (const s of analytics?.sessionsChronological ?? []) {
      const g = (s.gymName ?? '').trim();
      if (g) set.add(g);
    }
    return Array.from(set);
  }, [analytics]);

  const effectiveGymFilter: string | null | undefined = useMemo(() => {
    if (gymFilter === 'all') return null;
    if (gymFilter === 'auto') return undefined;
    return gymFilter;
  }, [gymFilter]);

  const visibleSessions = useMemo(() => {
    if (!analytics) return [];
    const list = analytics.sessionsChronological;
    if (gymFilter === 'all' || gymFilter === 'auto') return list;
    return list.filter((s) => (s.gymName ?? '').trim().toLowerCase() === gymFilter.toLowerCase());
  }, [analytics, gymFilter]);

  const deltaSummary = useMemo(() => {
    if (!analytics) return null;
    return computeExerciseDeltaSummary(analytics.sessionsChronological, effectiveGymFilter);
  }, [analytics, effectiveGymFilter]);

  const chartData = useMemo(() => {
    if (!analytics) return { primary: [], secondary: [], unit: 'kg', label: '1RM stimato' };
    const list = visibleSessions;
    if (chartMetric === 'e1rm') {
      return {
        primary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.bestE1RM })),
        secondary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.movingAvgE1RM })),
        unit: 'kg',
        label: '1RM seduta',
      };
    }
    if (chartMetric === 'weight') {
      return {
        primary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.maxWeightKg })),
        secondary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.movingAvgWeightKg })),
        unit: 'kg',
        label: 'Peso max',
      };
    }
    return {
      primary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.totalVolumeKg })),
      secondary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.movingAvgVolumeKg })),
      unit: 'kg',
      label: 'Volume seduta',
    };
  }, [analytics, visibleSessions, chartMetric]);

  const selectedSession = useMemo(() => {
    if (visibleSessions.length === 0 || selectedIdx == null) return null;
    return visibleSessions[Math.min(selectedIdx, visibleSessions.length - 1)] ?? null;
  }, [visibleSessions, selectedIdx]);

  const openEditSession = (sess: ExerciseSessionLog) => {
    setEditingSess(sess);
    setEditDate(sess.dateKey);
    setEditTitle(sess.sessionName);
    setEditGymName(sess.gymName ?? '');
    setEditExclude1RM(Boolean(sess.excludeFrom1RM));
    setEditSets(
      sess.sets.map((s) => ({
        id: s.setId,
        weightText: String(s.weightKg),
        repsText: String(s.reps),
        rpe: s.rpe,
        isFailure: s.isFailure,
      }))
    );
  };

  const scaleAllSets = (factor: number) => {
    setEditSets((prev) =>
      prev.map((row) => ({ ...row, weightText: formatScaledWeight(row.weightText, factor) }))
    );
  };

  const scaleSingleSet = (index: number, factor: number) => {
    setEditSets((prev) =>
      prev.map((row, idx) =>
        idx === index ? { ...row, weightText: formatScaledWeight(row.weightText, factor) } : row
      )
    );
  };

  const handleSaveSessionEdit = async () => {
    if (!editingSess) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate.trim())) {
      showToast({ title: 'Data non valida', subtitle: 'Usa il formato AAAA-MM-GG.', type: 'warning' });
      return;
    }
    const parsedSets = editSets
      .map((s) => ({
        id: s.id,
        weightKg: Math.max(0, parseFloat(s.weightText.replace(',', '.')) || 0),
        reps: Math.max(0, Math.round(parseFloat(s.repsText.replace(',', '.')) || 0)),
        rpe: s.rpe,
        isFailure: s.isFailure,
      }))
      .filter((s) => s.reps > 0 || s.weightKg > 0);

    if (parsedSets.length === 0) {
      showToast({
        title: 'Nessuna serie valida',
        subtitle: 'Inserisci almeno una serie o elimina la seduta.',
        type: 'warning',
      });
      return;
    }

    setSavingLog(true);
    try {
      const savedSessId = editingSess.sessionId;
      await getServices().workouts.updateExerciseSessionLog(
        savedSessId,
        route.params.exerciseId,
        {
          dateKey: editDate.trim(),
          sessionName: editTitle.trim() || editingSess.sessionName,
          gymName: editGymName.trim(),
          excludeFrom1RM: editExclude1RM,
          sets: parsedSets,
        }
      );
      setEditingSess(null);
      await load();
      showToast({ title: 'Seduta aggiornata' });

      if (!editExclude1RM && exercise) {
        const bestE1 = Math.max(0, ...parsedSets.map((s) => estimateE1RM(s.weightKg, s.reps)));
        const found = detectPerformanceAnomaly(
          {
            exerciseId: exercise.id,
            exerciseName: exercise.name,
            currentE1RM: bestE1,
            gymName: editGymName.trim(),
          },
          historySets,
          savedSessId
        );
        if (found) {
          setAnomalySessionId(savedSessId);
          setAnomaly(found);
        }
      }
    } catch (e) {
      showToast({
        title: 'Errore salvataggio',
        subtitle: e instanceof Error ? e.message : 'Impossibile salvare la seduta.',
        type: 'error',
      });
    } finally {
      setSavingLog(false);
    }
  };

  const handleDeleteSessionExercise = async () => {
    if (!editingSess) return;
    const ok = await confirm({
      title: 'Elimina seduta',
      message: `Rimuovere le serie di questo esercizio da "${editingSess.sessionName}"?`,
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().workouts.deleteExerciseFromSession(
      editingSess.sessionId,
      route.params.exerciseId
    );
    setEditingSess(null);
    await load();
    showToast({ title: 'Seduta rimossa' });
  };

  const openEditCustomExercise = () => {
    if (!exercise) return;
    setExNameDraft(exercise.name);
    setExPrimaryDraft(
      exercise.primaryMuscles[0] && exercise.primaryMuscles[0] !== 'other'
        ? exercise.primaryMuscles[0]
        : 'shoulders'
    );
    setExSecondaryDraft(exercise.secondaryMuscles ?? []);
    setExEquipDraft(exercise.equipment || 'machine');
    setExPatternDraft(exercise.movementPattern ?? classifyMovementPattern(exercise));
    setEditExOpen(true);
  };

  const handleSaveCustomExercise = async () => {
    if (!exercise) return;
    if (!exNameDraft.trim()) {
      showToast({ title: 'Nome richiesto', type: 'warning' });
      return;
    }
    setSavingEx(true);
    try {
      const updated = await getServices().exercises.updateCustom(exercise.id, {
        name: exNameDraft.trim(),
        primaryMuscles: [exPrimaryDraft],
        secondaryMuscles: exSecondaryDraft.filter((m) => m !== exPrimaryDraft),
        equipment: exEquipDraft,
        movementPattern: exPatternDraft,
      });
      setExercise(updated);
      setEditExOpen(false);
      await load();
      showToast({ title: 'Esercizio aggiornato' });
    } catch (e) {
      showToast({
        title: 'Errore aggiornamento',
        subtitle: e instanceof Error ? e.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingEx(false);
    }
  };

  if (!exercise) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.muted}>Caricamento esercizio...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const groupId = getPrimaryMuscleGroup(exercise);
  const groupMeta = getMuscleGroupMeta(groupId);
  const availableImages = (exercise.images ?? []).slice(0, 2);

  const handleDeleteCustom = async () => {
    const ok = await confirm({
      title: 'Elimina esercizio',
      message: `Eliminare "${exercise.name}"?`,
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().exercises.deleteCustom(exercise.id);
    showToast({ title: 'Esercizio eliminato' });
    nav.goBack();
  };

  const selectedMetricVal = selectedSession
    ? chartMetric === 'e1rm'
      ? `${selectedSession.bestE1RM} kg`
      : chartMetric === 'weight'
        ? `${selectedSession.maxWeightKg} kg`
        : `${selectedSession.totalVolumeKg.toLocaleString('it-IT')} kg`
    : '';
  const selectedAvgVal = selectedSession
    ? chartMetric === 'e1rm'
      ? `${selectedSession.movingAvgE1RM} kg`
      : chartMetric === 'weight'
        ? `${selectedSession.movingAvgWeightKg} kg`
        : `${selectedSession.movingAvgVolumeKg.toLocaleString('it-IT')} kg`
    : '';

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Foto di esecuzione affiancate (inizio / fine) */}
        {availableImages.length > 0 && availableImages.some((_, idx) => !imgFailed[idx]) ? (
          <View style={styles.imagesRow}>
            {availableImages.map((imgPath, idx) =>
              imgFailed[idx] ? null : (
                <View key={imgPath} style={styles.imgTile}>
                  <Image
                    source={{ uri: `${EXERCISE_IMAGE_BASE_URL}${imgPath}` }}
                    style={styles.execImg}
                    resizeMode="cover"
                    onError={() => setImgFailed((prev) => ({ ...prev, [idx]: true }))}
                  />
                  <View style={styles.phaseBadge}>
                    <Text style={styles.phaseText}>{idx === 0 ? 'Partenza' : 'Chiusura'}</Text>
                  </View>
                </View>
              )
            )}
          </View>
        ) : (
          <View style={styles.fallbackHero}>
            <MuscleIconSvg group={groupId} size={52} color={groupMeta.color} />
            <Text style={styles.fallbackSub}>
              {groupMeta.label} · {getEquipmentLabelIt(exercise.equipment)}
            </Text>
          </View>
        )}

        {/* Titolo pulito */}
        <View style={styles.titleBlock}>
          <View style={styles.titleTopRow}>
            <Text style={[styles.title, { flex: 1 }]}>{exercise.name}</Text>
            <Pressable
              onPress={openEditCustomExercise}
              style={styles.editIconBtn}
              hitSlop={8}
              accessibilityLabel="Modifica esercizio"
            >
              <Pencil size={17} color={colors.accent} />
            </Pressable>
          </View>
          <View style={styles.subtitleRow}>
            <View style={[styles.colorDot, { backgroundColor: groupMeta.color }]} />
            <Text style={styles.subtitle}>
              {getMuscleLabelIt(exercise.primaryMuscles[0])} · {getEquipmentLabelIt(exercise.equipment)} ·{' '}
              {getLevelLabelIt(exercise.level)}
            </Text>
          </View>
        </View>

        {/* Switch Progressi & Log | Istruzioni */}
        <View style={styles.segment}>
          <Pressable
            onPress={() => setActiveTab('progress')}
            style={[styles.segBtn, activeTab === 'progress' && styles.segBtnActive]}
          >
            <Text style={[styles.segText, activeTab === 'progress' && styles.segTextActive]}>
              Progressi e Log
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('info')}
            style={[styles.segBtn, activeTab === 'info' && styles.segBtnActive]}
          >
            <Text style={[styles.segText, activeTab === 'info' && styles.segTextActive]}>
              Istruzioni
            </Text>
          </Pressable>
        </View>

        {activeTab === 'progress' ? (
          <View style={styles.sectionGap}>
            {/* 4 KPI: Peso max, Volume max, 1RM teorico, Progresso Δ% */}
            <View style={styles.kpiGrid}>
              <SurfaceCard style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Peso max</Text>
                <Text style={styles.kpiValue}>
                  {analytics?.maxWeightKg ? `${analytics.maxWeightKg}` : '-'}
                  {analytics?.maxWeightKg ? <Text style={styles.kpiUnit}> kg</Text> : null}
                </Text>
                <Text style={styles.kpiDate}>
                  {analytics?.maxWeightDate ? formatShortDate(analytics.maxWeightDate) : 'nessun dato'}
                </Text>
              </SurfaceCard>
              <SurfaceCard style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Volume max</Text>
                <Text style={styles.kpiValue}>
                  {analytics?.maxSessionVolumeKg
                    ? analytics.maxSessionVolumeKg >= 1000
                      ? `${(analytics.maxSessionVolumeKg / 1000).toFixed(1)}t`
                      : `${analytics.maxSessionVolumeKg}`
                    : '-'}
                </Text>
                <Text style={styles.kpiDate}>
                  {analytics?.maxSessionVolumeDate
                    ? formatShortDate(analytics.maxSessionVolumeDate)
                    : 'a seduta'}
                </Text>
              </SurfaceCard>
              <SurfaceCard style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>1RM teorico</Text>
                <Text style={[styles.kpiValue, { color: colors.accent }]}>
                  {analytics?.bestE1RM ? `${analytics.bestE1RM}` : '-'}
                  {analytics?.bestE1RM ? <Text style={styles.kpiUnit}> kg</Text> : null}
                </Text>
                <Text style={styles.kpiDate}>
                  {analytics?.bestE1RMDate ? formatShortDate(analytics.bestE1RMDate) : 'Epley'}
                </Text>
              </SurfaceCard>
              <SurfaceCard style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Progresso 1RM</Text>
                <Text
                  style={[
                    styles.kpiValue,
                    deltaSummary
                      ? { color: deltaSummary.deltaPct >= 0 ? colors.accent : colors.danger }
                      : undefined,
                  ]}
                >
                  {deltaSummary
                    ? `${deltaSummary.deltaPct >= 0 ? '+' : ''}${deltaSummary.deltaPct.toFixed(1)}%`
                    : '-'}
                </Text>
                <Text style={styles.kpiDate} numberOfLines={1}>
                  {deltaSummary
                    ? deltaSummary.gymName || `${deltaSummary.sessionsCount} sed.`
                    : 'min 2 sed.'}
                </Text>
              </SurfaceCard>
            </View>

            {availableGyms.length >= 2 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.xs + 2 }}
              >
                <ChipFilter
                  label="Ultima palestra"
                  active={gymFilter === 'auto'}
                  onPress={() => setGymFilter('auto')}
                />
                {availableGyms.map((g) => (
                  <ChipFilter
                    key={g}
                    label={g}
                    active={gymFilter === g}
                    onPress={() => setGymFilter(g)}
                    tone="secondary"
                  />
                ))}
                <ChipFilter
                  label="Tutte"
                  active={gymFilter === 'all'}
                  onPress={() => setGymFilter('all')}
                />
              </ScrollView>
            ) : null}

            {/* Grafico andamento interattivo */}
            <SurfaceCard style={styles.card}>
              <View style={styles.chartTop}>
                <Text style={styles.sectionTitle}>Andamento</Text>
                <View style={styles.metricSwitch}>
                  {(
                    [
                      { key: 'e1rm', label: '1RM' },
                      { key: 'weight', label: 'Peso' },
                      { key: 'volume', label: 'Volume' },
                    ] as Array<{ key: ChartMetric; label: string }>
                  ).map((m) => (
                    <Pressable
                      key={m.key}
                      onPress={() => setChartMetric(m.key)}
                      style={[styles.msBtn, chartMetric === m.key && styles.msBtnActive]}
                    >
                      <Text style={[styles.msText, chartMetric === m.key && styles.msTextActive]}>
                        {m.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {selectedSession ? (
                <View style={styles.tooltipCard}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.tooltipDate}>
                      {formatItalianDate(selectedSession.dateKey)}
                    </Text>
                    <View style={styles.tooltipVals}>
                      <Text style={styles.tooltipVal}>{selectedMetricVal}</Text>
                      <Text style={styles.tooltipAvg}>Media 3 sed.: {selectedAvgVal}</Text>
                    </View>
                    {selectedSession.gymName || selectedSession.excludeFrom1RM ? (
                      <View style={styles.badgeLine}>
                        {selectedSession.gymName ? (
                          <View style={styles.gymBadge}>
                            <Text style={styles.gymBadgeTxt}>{selectedSession.gymName}</Text>
                          </View>
                        ) : null}
                        {selectedSession.excludeFrom1RM ? (
                          <View style={styles.exclBadge}>
                            <Text style={styles.exclBadgeTxt}>Esclusa da 1RM</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() => openEditSession(selectedSession)}
                    style={styles.tooltipEditBtn}
                  >
                    <Pencil size={13} color={colors.accent} />
                    <Text style={styles.tooltipEditTxt}>Modifica log</Text>
                  </Pressable>
                </View>
              ) : null}

              <TrendLineChart
                points={chartData.primary}
                secondaryPoints={chartData.secondary.length >= 2 ? chartData.secondary : undefined}
                primaryLabel={chartData.label}
                secondaryLabel="Media mobile (3 sed.)"
                unit={chartData.unit}
                accentColor={
                  chartMetric === 'e1rm'
                    ? colors.accent
                    : chartMetric === 'weight'
                      ? colors.secondary
                      : colors.warning
                }
                secondaryColor={colors.textPrimary}
                height={186}
                interactive
                selectedIndex={selectedIdx}
                onSelectIndex={setSelectedIdx}
                emptyLabel="Completa almeno una serie di questo esercizio per vedere il grafico."
              />
            </SurfaceCard>

            {/* Cronologia Log completa */}
            <View style={styles.logSection}>
              <View style={styles.logHeader}>
                <History size={16} color={colors.textSecondary} />
                <Text style={styles.sectionTitle}>
                  Cronologia ({analytics?.sessionsCount ?? 0} sedute)
                </Text>
              </View>

              {!analytics || analytics.sessionsRecentFirst.length === 0 ? (
                <EmptyState
                  icon={<Trophy size={20} color={colors.textSecondary} />}
                  title="Ancora nessun log"
                  description="Quando completi questo esercizio in un allenamento vedrai qui serie, massimali e progressi."
                />
              ) : (
                analytics.sessionsRecentFirst.map((sess) => {
                  const isHighlighted = selectedSession?.sessionId === sess.sessionId;
                  return (
                    <Pressable
                      key={sess.sessionId}
                      onPress={() => openEditSession(sess)}
                    >
                      <SurfaceCard
                        style={[
                          styles.sessCard,
                          isHighlighted && styles.sessCardActive,
                        ]}
                      >
                        <View style={styles.sessTop}>
                          <View style={{ flex: 1, gap: 3 }}>
                            <Text style={styles.sessDate}>{formatItalianDate(sess.dateKey)}</Text>
                            <Text style={styles.sessName} numberOfLines={1}>
                              {sess.sessionName}
                            </Text>
                            {sess.gymName || sess.excludeFrom1RM ? (
                              <View style={styles.badgeLine}>
                                {sess.gymName ? (
                                  <View style={styles.gymBadge}>
                                    <Text style={styles.gymBadgeTxt}>{sess.gymName}</Text>
                                  </View>
                                ) : null}
                                {sess.excludeFrom1RM ? (
                                  <View style={styles.exclBadge}>
                                    <Text style={styles.exclBadgeTxt}>Esclusa da 1RM</Text>
                                  </View>
                                ) : null}
                              </View>
                            ) : null}
                          </View>
                          <View style={styles.sessTotals}>
                            <Text style={styles.sessE1}>1RM {sess.bestE1RM} kg</Text>
                            <Text style={styles.sessVol}>
                              {sess.totalVolumeKg.toLocaleString('it-IT')} kg vol.
                            </Text>
                          </View>
                        </View>
                        <View style={styles.setsList}>
                          {sess.sets.map((s) => (
                            <View key={s.setId} style={styles.setLine}>
                              <Text style={styles.setNum}>S{s.setNumber}</Text>
                              <Text style={styles.setPerf}>
                                {s.weightKg} kg × {s.reps}
                              </Text>
                              <View style={styles.setMetaRight}>
                                {s.rpe != null ? (
                                  <Text style={styles.setRpe}>RPE {s.rpe}</Text>
                                ) : null}
                                {s.isFailure ? <Flame size={12} color={colors.warning} /> : null}
                                <Text style={styles.setE1}>
                                  {estimateE1RM(s.weightKg, s.reps)} kg
                                </Text>
                              </View>
                            </View>
                          ))}
                        </View>
                      </SurfaceCard>
                    </Pressable>
                  );
                })
              )}
            </View>
          </View>
        ) : (
          <View style={styles.sectionGap}>
            <SurfaceCard style={styles.card}>
              <Text style={styles.sectionTitle}>Muscoli coinvolti</Text>
              <View style={styles.tagWrap}>
                {exercise.primaryMuscles.map((m) => (
                  <View key={m} style={[styles.tag, styles.tagPrimary]}>
                    <Text style={[styles.tagText, { color: colors.accent }]}>
                      {getMuscleLabelIt(m)}
                    </Text>
                  </View>
                ))}
                {exercise.secondaryMuscles.map((m) => (
                  <View key={m} style={styles.tag}>
                    <Text style={styles.tagText}>{getMuscleLabelIt(m)}</Text>
                  </View>
                ))}
              </View>
            </SurfaceCard>

            <SurfaceCard style={styles.card}>
              <Text style={styles.sectionTitle}>Esecuzione</Text>
              {exercise.instructions.length === 0 ? (
                <Text style={styles.muted}>Nessuna istruzione disponibile.</Text>
              ) : (
                exercise.instructions.map((step, idx) => (
                  <View key={idx} style={styles.stepRow}>
                    <Text style={styles.stepNum}>{idx + 1}.</Text>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))
              )}
            </SurfaceCard>
          </View>
        )}

        <TactileButton
          label="Analizza curva biomeccanica"
          variant="surface"
          icon={<Activity size={17} color={colors.accent} />}
          onPress={() =>
            nav.navigate('BiomechanicsLab', {
              exerciseId: exercise.id,
              exerciseName: exercise.name,
            })
          }
        />

        {exercise.isCustom ? (
          <View style={styles.customActions}>
            <TactileButton
              label="Modifica esercizio personale"
              variant="surface"
              icon={<Pencil size={16} color={colors.secondary} />}
              onPress={openEditCustomExercise}
            />
            <TactileButton
              label="Elimina esercizio personale"
              variant="danger"
              icon={<Trash2 size={16} color={colors.danger} />}
              onPress={handleDeleteCustom}
            />
          </View>
        ) : null}
      </ScrollView>

      {/* Modale modifica rapida seduta (con ÷ 2 e × 2) */}
      <Modal
        visible={editingSess != null}
        animationType="slide"
        transparent
        onRequestClose={() => setEditingSess(null)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Modifica log seduta</Text>
              <Pressable onPress={() => setEditingSess(null)} hitSlop={8}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.sheetBody}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.twoCol}>
                <View style={{ width: 128, gap: 4 }}>
                  <Text style={styles.fieldLbl}>Data</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editDate}
                    onChangeText={setEditDate}
                    placeholder="2026-12-28"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLbl}>Titolo</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editTitle}
                    onChangeText={setEditTitle}
                    placeholder="Allenamento"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>

              <View style={{ gap: 4 }}>
                <Text style={styles.fieldLbl}>Palestra</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={editGymName}
                  onChangeText={setEditGymName}
                  placeholder="Es. McFIT, FitUp"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={styles.toggleRow}>
                <Text style={styles.toggleLbl}>Escludi dal calcolo 1RM</Text>
                <Switch
                  value={editExclude1RM}
                  onValueChange={setEditExclude1RM}
                  trackColor={{ false: colors.surface3, true: colors.warning }}
                  thumbColor={colors.textPrimary}
                />
              </View>

              <View style={styles.scaleBar}>
                <Text style={styles.scaleLbl}>Correzione rapida pesi:</Text>
                <View style={styles.scaleBtns}>
                  <Pressable onPress={() => scaleAllSets(0.5)} style={styles.scaleBtn}>
                    <Text style={styles.scaleBtnTxt}>÷ 2</Text>
                  </Pressable>
                  <Pressable onPress={() => scaleAllSets(2)} style={styles.scaleBtn}>
                    <Text style={styles.scaleBtnTxt}>× 2</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.editSetList}>
                {editSets.map((row, idx) => (
                  <View key={`${row.id ?? 'new'}_${idx}`} style={styles.editSetRow}>
                    <Text style={styles.editSetIdx}>S{idx + 1}</Text>
                    <TextInput
                      style={styles.numInput}
                      keyboardType="decimal-pad"
                      value={row.weightText}
                      onChangeText={(v) =>
                        setEditSets((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, weightText: v } : r))
                        )
                      }
                      placeholder="kg"
                      placeholderTextColor={colors.textMuted}
                    />
                    <Text style={styles.xSep}>×</Text>
                    <TextInput
                      style={[styles.numInput, { width: 56 }]}
                      keyboardType="number-pad"
                      value={row.repsText}
                      onChangeText={(v) =>
                        setEditSets((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, repsText: v } : r))
                        )
                      }
                      placeholder="rep"
                      placeholderTextColor={colors.textMuted}
                    />
                    <Pressable
                      onPress={() => scaleSingleSet(idx, 0.5)}
                      style={styles.miniScaleBtn}
                    >
                      <Text style={styles.miniScaleTxt}>÷2</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => scaleSingleSet(idx, 2)}
                      style={styles.miniScaleBtn}
                    >
                      <Text style={styles.miniScaleTxt}>×2</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        setEditSets((prev) => prev.filter((_, i) => i !== idx))
                      }
                      hitSlop={8}
                      style={styles.delRowBtn}
                    >
                      <Trash2 size={15} color={colors.danger} />
                    </Pressable>
                  </View>
                ))}
              </View>

              <TactileButton
                label="Aggiungi serie"
                variant="surface"
                compact
                icon={<Plus size={15} color={colors.textPrimary} />}
                onPress={() =>
                  setEditSets((prev) => {
                    const last = prev[prev.length - 1];
                    return [
                      ...prev,
                      {
                        weightText: last?.weightText ?? '0',
                        repsText: last?.repsText ?? '10',
                        rpe: null,
                        isFailure: false,
                      },
                    ];
                  })
                }
              />

              <View style={styles.sheetFooter}>
                <TactileButton
                  label="Salva modifiche"
                  loading={savingLog}
                  onPress={handleSaveSessionEdit}
                />
                <TactileButton
                  label="Elimina seduta"
                  variant="danger"
                  compact
                  onPress={handleDeleteSessionExercise}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modale modifica esercizio personale */}
      <Modal
        visible={editExOpen}
        animationType="slide"
        onRequestClose={() => setEditExOpen(false)}
      >
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Modifica esercizio</Text>
            <Pressable onPress={() => setEditExOpen(false)} hitSlop={8}>
              <X size={20} color={colors.textSecondary} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.editExBody}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLbl}>Nome</Text>
              <TextInput
                style={styles.fieldInput}
                value={exNameDraft}
                onChangeText={setExNameDraft}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLbl}>Muscolo primario</Text>
              <View style={styles.wrapChips}>
                {ALL_RAW_MUSCLES.map((m) => (
                  <ChipFilter
                    key={m.id}
                    label={m.label}
                    active={exPrimaryDraft === m.id}
                    onPress={() => setExPrimaryDraft(m.id)}
                  />
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLbl}>Muscoli secondari</Text>
              <View style={styles.wrapChips}>
                {ALL_RAW_MUSCLES.filter((m) => m.id !== exPrimaryDraft).map((m) => {
                  const active = exSecondaryDraft.includes(m.id);
                  return (
                    <ChipFilter
                      key={m.id}
                      label={m.label}
                      active={active}
                      tone="secondary"
                      onPress={() =>
                        setExSecondaryDraft((prev) =>
                          prev.includes(m.id)
                            ? prev.filter((x) => x !== m.id)
                            : [...prev, m.id]
                        )
                      }
                    />
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLbl}>Attrezzatura</Text>
              <View style={styles.wrapChips}>
                {EQUIPMENT_FILTER_CARDS.map((eq) => (
                  <ChipFilter
                    key={eq.id}
                    label={eq.label}
                    active={exEquipDraft === eq.id}
                    onPress={() => setExEquipDraft(eq.id)}
                    tone="secondary"
                  />
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLbl}>Pattern motorio</Text>
              <View style={styles.wrapChips}>
                {MOVEMENT_PATTERNS.map((pat) => (
                  <ChipFilter
                    key={pat}
                    label={getMovementPatternLabelIt(pat)}
                    active={exPatternDraft === pat}
                    onPress={() => setExPatternDraft(pat)}
                  />
                ))}
              </View>
            </View>

            <TactileButton
              label="Salva esercizio"
              loading={savingEx}
              onPress={handleSaveCustomExercise}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <AnomalyCheckModal
        anomaly={anomaly}
        onExclude={async () => {
          if (anomalySessionId) {
            await getServices().workouts.updateSessionMetadata(anomalySessionId, {
              excludeFrom1RM: true,
            });
            await load();
            showToast({ title: 'Esclusa dal calcolo 1RM', type: 'info' });
          }
          setAnomaly(null);
          setAnomalySessionId(null);
        }}
        onChangeGym={async (newGym) => {
          if (anomalySessionId) {
            await getServices().workouts.updateSessionMetadata(anomalySessionId, {
              gymName: newGym,
            });
            await getServices().profile.updateProfile({ defaultGymName: newGym });
            await load();
            showToast({ title: `Palestra aggiornata: ${newGym}`, type: 'info' });
          }
          setAnomaly(null);
          setAnomalySessionId(null);
        }}
        onScaleWeight={async (factor) => {
          if (anomalySessionId && analytics) {
            const targetSess = analytics.sessionsChronological.find(
              (s) => s.sessionId === anomalySessionId
            );
            if (targetSess) {
              await getServices().workouts.updateExerciseSessionLog(
                anomalySessionId,
                route.params.exerciseId,
                {
                  dateKey: targetSess.dateKey,
                  sessionName: targetSess.sessionName,
                  gymName: targetSess.gymName,
                  excludeFrom1RM: false,
                  sets: targetSess.sets.map((s) => ({
                    id: s.setId,
                    weightKg: Math.round(s.weightKg * factor * 20) / 20,
                    reps: s.reps,
                    rpe: s.rpe,
                    isFailure: s.isFailure,
                  })),
                }
              );
              await load();
              showToast({ title: `Pesi corretti (${factor === 0.5 ? '÷ 2' : '× 2'})` });
            }
          }
          setAnomaly(null);
          setAnomalySessionId(null);
        }}
        onKeep={() => {
          setAnomaly(null);
          setAnomalySessionId(null);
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  imagesRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  imgTile: {
    flex: 1,
    height: 170,
    borderRadius: radii.card,
    overflow: 'hidden',
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.imageOutline,
  },
  execImg: {
    width: '100%',
    height: '100%',
  },
  phaseBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: colors.overlay,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  phaseText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  fallbackHero: {
    height: 140,
    borderRadius: radii.card,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  fallbackSub: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  titleBlock: {
    gap: 6,
  },
  titleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  editIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.title,
    fontSize: 23,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  segment: {
    flexDirection: 'row',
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
  sectionGap: {
    gap: spacing.lg,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    width: '48.6%',
    padding: spacing.md,
    gap: 3,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.textMuted,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  kpiUnit: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  kpiDate: {
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  card: {
    gap: spacing.md,
  },
  chartTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.section,
  },
  metricSwitch: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: radii.sm,
    padding: 2,
    gap: 2,
  },
  msBtn: {
    paddingHorizontal: 10,
    minHeight: 30,
    borderRadius: 6,
    justifyContent: 'center',
  },
  msBtnActive: {
    backgroundColor: colors.surface3,
  },
  msText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  msTextActive: {
    color: colors.textPrimary,
  },
  tooltipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface2,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  tooltipDate: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  tooltipVals: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  tooltipVal: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  tooltipAvg: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  tooltipEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    minHeight: 34,
  },
  tooltipEditTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accent,
  },
  logSection: {
    gap: spacing.sm,
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  sessCard: {
    gap: spacing.sm,
  },
  sessCardActive: {
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  sessTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sessDate: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  sessName: {
    fontSize: 12,
    color: colors.textMuted,
  },
  sessTotals: {
    alignItems: 'flex-end',
    gap: 2,
  },
  sessE1: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  sessVol: {
    fontSize: 11,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  setsList: {
    gap: 6,
  },
  setLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  setNum: {
    width: 26,
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  setPerf: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  setMetaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  setRpe: {
    fontSize: 11,
    color: colors.secondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  setE1: {
    width: 58,
    textAlign: 'right',
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tag: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tagPrimary: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accentBorder,
  },
  tagText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  stepRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  stepNum: {
    width: 20,
    fontSize: 14,
    fontWeight: '600',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  stepText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
    flex: 1,
  },
  customActions: {
    gap: spacing.sm,
  },
  muted: {
    color: colors.textSecondary,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: colors.surface1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    maxHeight: '86%',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sheetTitle: {
    ...typography.title,
    fontSize: 19,
  },
  sheetBody: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  fieldLbl: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  fieldInput: {
    backgroundColor: colors.bg,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  badgeLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  gymBadge: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  gymBadgeTxt: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.secondary,
  },
  exclBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderRadius: radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  exclBadgeTxt: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.warning,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  toggleLbl: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  scaleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  scaleLbl: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  scaleBtns: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  scaleBtn: {
    backgroundColor: colors.secondaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleBtnTxt: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.secondary,
    fontVariant: ['tabular-nums'],
  },
  editSetList: {
    gap: spacing.sm,
  },
  editSetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editSetIdx: {
    width: 24,
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  numInput: {
    width: 68,
    minHeight: 42,
    backgroundColor: colors.bg,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  xSep: {
    fontSize: 13,
    color: colors.textMuted,
  },
  miniScaleBtn: {
    backgroundColor: colors.surface2,
    borderRadius: radii.sm,
    paddingHorizontal: 7,
    minHeight: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniScaleTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.secondary,
    fontVariant: ['tabular-nums'],
  },
  delRowBtn: {
    marginLeft: 'auto',
    padding: 6,
  },
  sheetFooter: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  modalSafe: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  editExBody: {
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
});
