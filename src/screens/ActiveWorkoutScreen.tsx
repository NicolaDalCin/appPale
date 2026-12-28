import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeftRight,
  Check,
  Flame,
  Plus,
  RefreshCw,
  Timer,
  Trash2,
  Trophy,
} from 'lucide-react-native';
import { getServices } from '../services';
import {
  detectPerformanceAnomaly,
  detectSetPRs,
  estimateE1RM,
  updateBaselineWithSet,
  type AnomalyCheckResult,
  type ExerciseBaseline,
  type HistoricalSetEntry,
  type PRReward,
} from '../services/analytics/progressionEngine';
import type {
  Exercise,
  LastExercisePerformance,
  WorkoutSession,
  WorkoutSet,
} from '../types/models';
import { createId } from '../utils/id';
import { formatDuration } from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ExerciseThumbnail } from '../components/exercises/ExerciseThumbnail';
import { ExercisePickerModal } from '../components/exercises/ExercisePickerModal';
import { PRRewardToast } from '../components/workout/PRRewardToast';
import { AnomalyCheckModal } from '../components/workout/AnomalyCheckModal';
import { useToast } from '../components/ui/Toast';
import { useConfirm } from '../components/ui/ConfirmDialog';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'ActiveWorkout'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

interface ExerciseGroup {
  exerciseId: string;
  exerciseName: string;
  sets: WorkoutSet[];
}

export function ActiveWorkoutScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [allHistorySets, setAllHistorySets] = useState<HistoricalSetEntry[]>([]);
  const [anomaly, setAnomaly] = useState<AnomalyCheckResult | null>(null);
  const [anomalySet, setAnomalySet] = useState<WorkoutSet | null>(null);
  const [checkedAnomalyExIds, setCheckedAnomalyExIds] = useState<Record<string, boolean>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restLeftSec, setRestLeftSec] = useState(0);
  const [restRunning, setRestRunning] = useState(false);
  const [prevPerfMap, setPrevPerfMap] = useState<Record<string, LastExercisePerformance | null>>({});

  // PR tracking & motivational rewards
  const [baselineMap, setBaselineMap] = useState<Record<string, ExerciseBaseline>>({});
  const [prSetIds, setPrSetIds] = useState<Record<string, boolean>>({});
  const [sessionPRs, setSessionPRs] = useState<PRReward[]>([]);
  const [toastRewards, setToastRewards] = useState<PRReward[]>([]);
  const [finishSummary, setFinishSummary] = useState<{
    durationSec: number;
    totalVolumeKg: number;
    setsDone: number;
    prs: PRReward[];
  } | null>(null);

  // Unified Exercise picker modal (add or replace same muscle group)
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<'add' | 'replace'>('add');
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());

  const loadSession = useCallback(async () => {
    const svc = getServices();
    let s: WorkoutSession | null = null;
    if (route.params?.sessionId) {
      s = await svc.workouts.getSessionById(route.params.sessionId);
    }
    if (!s) {
      s = await svc.workouts.getActiveSession();
    }
    if (!s) {
      s = await svc.workouts.startSession(null, 'Allenamento libero');
    }
    setSession(s);

    const [summaryMap, catalog, histSets] = await Promise.all([
      svc.workouts.getExerciseSummaryMap(),
      svc.exercises.search({ limit: 2000 }),
      svc.workouts.getAllCompletedSetsWithDate(),
    ]);
    setAllHistorySets(histSets);
    const exMap = new Map<string, Exercise>();
    for (const ex of catalog) exMap.set(ex.id, ex);
    setExerciseMap(exMap);
    setBaselineMap(summaryMap);

    const uniqueIds = Array.from(new Set(s.sets.map((x) => x.exerciseId)));
    const map: Record<string, LastExercisePerformance | null> = {};
    for (const id of uniqueIds) {
      map[id] = await svc.workouts.getLastPerformanceForExercise(id);
    }
    setPrevPerfMap(map);
  }, [route.params?.sessionId]);

  useFocusEffect(
    useCallback(() => {
      loadSession().catch(() => {});
    }, [loadSession])
  );

  useEffect(() => {
    if (!session) return;
    const tick = () => {
      const diff = Math.round((Date.now() - new Date(session.startedAt).getTime()) / 1000);
      setElapsedSec(Math.max(0, diff));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session?.startedAt]);

  useEffect(() => {
    if (!restRunning) return;
    const id = setInterval(() => {
      setRestLeftSec((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [restRunning]);

  const handlePickerSelect = async (ex: Exercise) => {
    if (!session) return;
    const svc = getServices();
    if (pickerMode === 'replace' && replaceTargetId) {
      const prevPerf = await svc.workouts.getLastPerformanceForExercise(ex.id);
      const updatedSets = await svc.workouts.replaceExerciseInSession(
        session.id,
        replaceTargetId,
        ex.id,
        ex.name,
        prevPerf?.weightKg ?? 0
      );
      setPrevPerfMap((m) => ({ ...m, [ex.id]: prevPerf }));
      setSession((prev) => (prev ? { ...prev, sets: updatedSets } : prev));
    } else {
      const prevPerf = await svc.workouts.getLastPerformanceForExercise(ex.id);
      const created: WorkoutSet[] = [];
      for (let i = 1; i <= 3; i++) {
        const s: WorkoutSet = {
          id: createId('set'),
          sessionId: session.id,
          exerciseId: ex.id,
          exerciseName: ex.name,
          setNumber: i,
          weightKg: prevPerf?.weightKg ?? 0,
          reps: prevPerf?.reps ?? 10,
          rpe: null,
          isFailure: false,
          completed: false,
          restSeconds: 90,
          completedAt: null,
        };
        created.push(await svc.workouts.upsertSet(s));
      }
      setPrevPerfMap((m) => ({ ...m, [ex.id]: prevPerf }));
      setSession((prev) => (prev ? { ...prev, sets: [...prev.sets, ...created] } : prev));
    }
    setPickerOpen(false);
    setReplaceTargetId(null);
  };

  const groups = useMemo<ExerciseGroup[]>(() => {
    if (!session) return [];
    const order: string[] = [];
    const byId = new Map<string, ExerciseGroup>();
    for (const set of session.sets) {
      if (!byId.has(set.exerciseId)) {
        order.push(set.exerciseId);
        byId.set(set.exerciseId, {
          exerciseId: set.exerciseId,
          exerciseName: set.exerciseName,
          sets: [],
        });
      }
      byId.get(set.exerciseId)!.sets.push(set);
    }
    return order.map((id) => byId.get(id)!);
  }, [session]);

  const updateSet = async (nextSet: WorkoutSet, triggerRest = false) => {
    if (!session) return;
    const saved = await getServices().workouts.upsertSet(nextSet);
    setSession((prev) =>
      prev
        ? {
            ...prev,
            sets: prev.sets.map((s) => (s.id === saved.id ? saved : s)),
          }
        : prev
    );

    if (triggerRest && saved.completed) {
      const currentBase = baselineMap[saved.exerciseId];
      const detected = detectSetPRs(saved, currentBase);
      if (detected.length > 0) {
        setPrSetIds((prev) => ({ ...prev, [saved.id]: true }));
        setSessionPRs((prev) => [...detected, ...prev]);
        setToastRewards(detected);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }

      if (saved.weightKg > 0 && saved.reps > 0) {
        setBaselineMap((prev) => ({
          ...prev,
          [saved.exerciseId]: updateBaselineWithSet(prev[saved.exerciseId], saved),
        }));

        if (!checkedAnomalyExIds[saved.exerciseId]) {
          const found = detectPerformanceAnomaly(
            {
              exerciseId: saved.exerciseId,
              exerciseName: saved.exerciseName,
              currentE1RM: estimateE1RM(saved.weightKg, saved.reps),
              gymName: session.gymName,
            },
            allHistorySets,
            session.id
          );
          if (found) {
            setCheckedAnomalyExIds((prev) => ({ ...prev, [saved.exerciseId]: true }));
            setAnomalySet(saved);
            setAnomaly(found);
          }
        }
      }

      setRestLeftSec(saved.restSeconds || 90);
      setRestRunning(true);
    }
  };

  const addSetToGroup = async (group: ExerciseGroup) => {
    if (!session) return;
    const last = group.sets[group.sets.length - 1];
    const newSet: WorkoutSet = {
      id: createId('set'),
      sessionId: session.id,
      exerciseId: group.exerciseId,
      exerciseName: group.exerciseName,
      setNumber: group.sets.length + 1,
      weightKg: last?.weightKg ?? 0,
      reps: last?.reps ?? 10,
      rpe: null,
      isFailure: false,
      completed: false,
      restSeconds: last?.restSeconds ?? 90,
      completedAt: null,
    };
    const saved = await getServices().workouts.upsertSet(newSet);
    setSession((prev) => (prev ? { ...prev, sets: [...prev.sets, saved] } : prev));
  };

  const removeSet = async (setId: string) => {
    await getServices().workouts.deleteSet(setId);
    setSession((prev) =>
      prev ? { ...prev, sets: prev.sets.filter((s) => s.id !== setId) } : prev
    );
  };

  const addExercise = handlePickerSelect;

  const handleFinish = async () => {
    if (!session) return;
    const doneCount = session.sets.filter((s) => s.completed).length;
    const ok = await confirm({
      title: 'Concludi allenamento',
      message:
        doneCount > 0
          ? `Hai completato ${doneCount} serie. Vuoi salvare la sessione?`
          : 'Nessuna serie segnata come completata. Vuoi salvare comunque?',
      confirmLabel: 'Salva e chiudi',
    });
    if (!ok) return;
    const finished = await getServices().workouts.finishSession(session.id);
    setFinishSummary({
      durationSec: finished.durationSec,
      totalVolumeKg: finished.totalVolumeKg,
      setsDone: doneCount,
      prs: sessionPRs,
    });
  };

  const handleDiscard = async () => {
    if (!session) return;
    const ok = await confirm({
      title: 'Elimina sessione',
      message: 'Tutti i dati di questa sessione attiva verranno rimossi.',
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().workouts.discardSession(session.id);
    showToast({ title: 'Sessione eliminata', type: 'info' });
    nav.goBack();
  };

  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.muted}>Caricamento sessione...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const totalVolume = session.sets
    .filter((s) => s.completed)
    .reduce((acc, s) => acc + s.weightKg * s.reps, 0);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {/* Toast Reward PR animato */}
      <PRRewardToast rewards={toastRewards} onDismiss={() => setToastRewards([])} />

      {/* Barra superiore pulita */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sessionName} numberOfLines={1}>
            {session.name}
          </Text>
          <Text style={styles.liveStats}>
            {formatDuration(elapsedSec)} · {Math.round(totalVolume).toLocaleString('it-IT')} kg
            {sessionPRs.length > 0 ? ` · ${sessionPRs.length} PR` : ''}
          </Text>
        </View>
        <View style={styles.topBtns}>
          <Pressable
            onPress={handleDiscard}
            style={styles.discardBtn}
            accessibilityLabel="Scarta sessione"
          >
            <Trash2 size={18} color={colors.danger} />
          </Pressable>
          <TactileButton label="Fine" compact onPress={handleFinish} />
        </View>
      </View>

      {/* Timer Recupero Automatico */}
      {restRunning || restLeftSec > 0 ? (
        <View style={styles.restBanner}>
          <View style={styles.restLeft}>
            <Timer size={18} color={colors.accent} />
            <Text style={styles.restTime}>{formatDuration(restLeftSec)}</Text>
            <Text style={styles.restLabel}>Recupero</Text>
          </View>
          <View style={styles.restControls}>
            <Pressable
              onPress={() => setRestLeftSec((s) => Math.max(0, s - 15))}
              style={styles.restChip}
            >
              <Text style={styles.restChipText}>-15s</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setRestLeftSec((s) => s + 15);
                setRestRunning(true);
              }}
              style={styles.restChip}
            >
              <Text style={styles.restChipText}>+15s</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setRestRunning(false);
                setRestLeftSec(0);
              }}
              style={styles.restSkip}
            >
              <Text style={styles.restSkipText}>Salta</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {groups.map((group) => {
          const prevPerf = prevPerfMap[group.exerciseId];
          const refWeight =
            group.sets.find((s) => s.weightKg > 0)?.weightKg ?? prevPerf?.weightKg ?? 40;
          return (
            <SurfaceCard key={group.exerciseId} style={styles.exCard}>
              <View style={styles.exHeader}>
                <Pressable
                  onPress={() => nav.navigate('ExerciseDetail', { exerciseId: group.exerciseId })}
                  style={styles.exTitleWrap}
                >
                  <ExerciseThumbnail
                    exercise={exerciseMap.get(group.exerciseId)}
                    size={42}
                    shape="circle"
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.exName} numberOfLines={2}>{group.exerciseName}</Text>
                    {prevPerf ? (
                      <Text style={styles.prevHint}>
                        Prec: {prevPerf.weightKg} kg × {prevPerf.reps}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
                <View style={styles.exActionBtns}>
                  <Pressable
                    onPress={() => {
                      setReplaceTargetId(group.exerciseId);
                      setPickerMode('replace');
                      setPickerOpen(true);
                    }}
                    style={styles.smallSwapIcon}
                    accessibilityLabel="Sostituisci esercizio"
                  >
                    <RefreshCw size={14} color={colors.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      nav.navigate('LoadConverter', {
                        sourceExerciseName: group.exerciseName,
                        sourceWeightKg: refWeight,
                        activeSwap: {
                          sessionId: session.id,
                          oldExerciseId: group.exerciseId,
                          oldExerciseName: group.exerciseName,
                          currentWeightKg: refWeight,
                        },
                      })
                    }
                    style={styles.swapBtn}
                    accessibilityLabel="Carico equivalente"
                  >
                    <ArrowLeftRight size={14} color={colors.secondary} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.colHeader}>
                <Text style={[styles.colLabel, { width: 28 }]}>#</Text>
                <Text style={[styles.colLabel, { flex: 1 }]}>KG</Text>
                <Text style={[styles.colLabel, { flex: 1 }]}>REPS</Text>
                <Text style={[styles.colLabel, { width: 44, textAlign: 'center' }]}>RPE</Text>
                <Text style={[styles.colLabel, { width: 42, textAlign: 'center' }]}>CED</Text>
                <Text style={[styles.colLabel, { width: 46, textAlign: 'center' }]}>OK</Text>
              </View>

              {group.sets.map((s) => {
                const isPR = Boolean(prSetIds[s.id]);
                return (
                  <View
                    key={s.id}
                    style={[
                      styles.setRow,
                      s.completed && styles.setRowDone,
                      isPR && styles.setRowPR,
                    ]}
                  >
                    <Pressable onLongPress={() => removeSet(s.id)} style={styles.setNumBox}>
                      {isPR ? (
                        <Trophy size={14} color={colors.warning} />
                      ) : (
                        <Text style={styles.setNum}>{s.setNumber}</Text>
                      )}
                    </Pressable>
                    <TextInput
                      style={styles.numInput}
                      keyboardType="decimal-pad"
                      value={s.weightKg === 0 ? '' : String(s.weightKg)}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      onChangeText={(txt) => {
                        const val = parseFloat(txt.replace(',', '.'));
                        updateSet({ ...s, weightKg: Number.isFinite(val) ? val : 0 });
                      }}
                    />
                    <TextInput
                      style={styles.numInput}
                      keyboardType="numeric"
                      value={s.reps === 0 ? '' : String(s.reps)}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      onChangeText={(txt) => {
                        const val = parseInt(txt, 10);
                        updateSet({ ...s, reps: Number.isFinite(val) ? val : 0 });
                      }}
                    />
                    <Pressable
                      onPress={() => {
                        const cycle: Array<number | null> = [null, 6, 7, 8, 9, 10];
                        const nextIdx = (cycle.indexOf(s.rpe) + 1) % cycle.length;
                        updateSet({ ...s, rpe: cycle[nextIdx] });
                      }}
                      style={styles.rpeBtn}
                    >
                      <Text style={[styles.rpeText, s.rpe != null && { color: colors.secondary }]}>
                        {s.rpe ?? '-'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => updateSet({ ...s, isFailure: !s.isFailure })}
                      style={[styles.failBtn, s.isFailure && styles.failBtnActive]}
                      accessibilityLabel="Serie a cedimento"
                    >
                      <Flame size={15} color={s.isFailure ? colors.warning : colors.textMuted} />
                    </Pressable>
                    <Pressable
                      onPress={() => updateSet({ ...s, completed: !s.completed }, !s.completed)}
                      style={[styles.checkBtn, s.completed && styles.checkBtnDone]}
                      accessibilityLabel="Completa serie"
                    >
                      <Check
                        size={18}
                        color={s.completed ? colors.onAccent : colors.textMuted}
                        strokeWidth={2.8}
                      />
                    </Pressable>
                  </View>
                );
              })}

              <Pressable onPress={() => addSetToGroup(group)} style={styles.addSetBtn}>
                <Plus size={15} color={colors.textSecondary} />
                <Text style={styles.addSetText}>Aggiungi serie</Text>
              </Pressable>
            </SurfaceCard>
          );
        })}

        <TactileButton
          label="Aggiungi esercizio"
          variant="surface"
          icon={<Plus size={18} color={colors.textPrimary} />}
          onPress={() => {
            setReplaceTargetId(null);
            setPickerMode('add');
            setPickerOpen(true);
          }}
        />
      </ScrollView>

      <ExercisePickerModal
        visible={pickerOpen}
        mode={pickerMode}
        referenceExercise={replaceTargetId ? exerciseMap.get(replaceTargetId) ?? null : null}
        excludeExerciseId={replaceTargetId}
        onClose={() => {
          setPickerOpen(false);
          setReplaceTargetId(null);
        }}
        onSelect={addExercise}
        onInspectExercise={(ex) => {
          setPickerOpen(false);
          nav.navigate('ExerciseDetail', { exerciseId: ex.id, exercise: ex });
        }}
      />

      {/* Modal Riepilogo Fine Allenamento & PR Celebrativi */}
      <Modal visible={finishSummary != null} transparent animationType="fade">
        <View style={styles.summaryOverlay}>
          <SurfaceCard elevated style={styles.summaryCard}>
            <View style={styles.summaryIcon}>
              <Trophy size={28} color={finishSummary?.prs.length ? colors.warning : colors.accent} />
            </View>
            <Text style={styles.summaryTitle}>
              {finishSummary?.prs.length
                ? `${finishSummary.prs.length} nuovi record battuti`
                : 'Allenamento salvato'}
            </Text>
            <Text style={styles.summaryStats}>
              {finishSummary ? formatDuration(finishSummary.durationSec) : ''} ·{' '}
              {finishSummary?.setsDone ?? 0} serie ·{' '}
              {finishSummary?.totalVolumeKg.toLocaleString('it-IT') ?? 0} kg
            </Text>

            {finishSummary && finishSummary.prs.length > 0 ? (
              <View style={styles.prListBox}>
                {finishSummary.prs.slice(0, 5).map((pr, idx) => (
                  <View key={`${pr.exerciseId}_${pr.type}_${idx}`} style={styles.prSummaryRow}>
                    <Text style={styles.prSummaryName} numberOfLines={1}>
                      {pr.exerciseName}
                    </Text>
                    <Text style={styles.prSummaryDelta}>
                      {pr.label} {pr.deltaLabel}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <TactileButton
              label="Torna alla Home"
              onPress={() => {
                setFinishSummary(null);
                nav.goBack();
              }}
            />
          </SurfaceCard>
        </View>
      </Modal>

      <AnomalyCheckModal
        anomaly={anomaly}
        onExclude={async () => {
          if (session) {
            await getServices().workouts.updateSessionMetadata(session.id, {
              excludeFrom1RM: true,
            });
            setSession((prev) => (prev ? { ...prev, excludeFrom1RM: true } : prev));
            showToast({ title: 'Sessione esclusa dal calcolo 1RM', type: 'info' });
          }
          setAnomaly(null);
          setAnomalySet(null);
        }}
        onChangeGym={async (newGym) => {
          if (session) {
            await getServices().workouts.updateSessionMetadata(session.id, {
              gymName: newGym,
            });
            await getServices().profile.updateProfile({ defaultGymName: newGym });
            setSession((prev) => (prev ? { ...prev, gymName: newGym } : prev));
            showToast({ title: `Palestra impostata: ${newGym}`, type: 'info' });
          }
          setAnomaly(null);
          setAnomalySet(null);
        }}
        onScaleWeight={async (factor) => {
          if (anomalySet) {
            const nextWeight = Math.round(anomalySet.weightKg * factor * 20) / 20;
            await updateSet({ ...anomalySet, weightKg: nextWeight }, false);
            showToast({ title: `Peso corretto a ${nextWeight} kg` });
          }
          setAnomaly(null);
          setAnomalySet(null);
        }}
        onKeep={() => {
          setAnomaly(null);
          setAnomalySet(null);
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
  muted: {
    color: colors.textSecondary,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface1,
    gap: spacing.md,
  },
  sessionName: {
    ...typography.section,
  },
  liveStats: {
    fontSize: 13,
    color: colors.accent,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  topBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  discardBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    backgroundColor: colors.dangerMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface2,
    borderBottomWidth: 1,
    borderBottomColor: colors.accentBorder,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  restLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  restTime: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  restLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  restControls: {
    flexDirection: 'row',
    gap: 6,
  },
  restChip: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surface3,
    justifyContent: 'center',
  },
  restChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  restSkip: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.accentMuted,
    justifyContent: 'center',
  },
  restSkipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accent,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  exCard: {
    gap: spacing.md,
  },
  exHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  exTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  exActionBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallSwapIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exName: {
    ...typography.section,
    fontSize: 15,
  },
  prevHint: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  swapBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.secondaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  colLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textMuted,
    letterSpacing: 0.4,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 3,
    paddingHorizontal: 2,
    borderRadius: radii.inner,
  },
  setRowDone: {
    backgroundColor: 'rgba(163, 230, 53, 0.05)',
  },
  setRowPR: {
    backgroundColor: 'rgba(245, 158, 11, 0.09)',
  },
  setNumBox: {
    width: 28,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setNum: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  numInput: {
    flex: 1,
    height: 44,
    backgroundColor: colors.surface2,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rpeBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rpeText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  failBtn: {
    width: 42,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  failBtnActive: {
    backgroundColor: colors.warningMuted,
    borderColor: 'rgba(245, 158, 11, 0.45)',
  },
  checkBtn: {
    width: 46,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtnDone: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  addSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  addSetText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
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
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
  },
  pickerList: {
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface1,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm + 2,
  },
  pickerName: {
    ...typography.bodyMedium,
    fontSize: 14,
  },
  pickerMeta: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  summaryOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  summaryCard: {
    gap: spacing.md,
    alignItems: 'stretch',
  },
  summaryIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surface3,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: {
    ...typography.title,
    textAlign: 'center',
  },
  summaryStats: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  prListBox: {
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    padding: spacing.md,
    gap: spacing.sm,
  },
  prSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  prSummaryName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
  },
  prSummaryDelta: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
});
