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
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeftRight,
  Check,
  Flame,
  Plus,
  Search,
  Timer,
  Trash2,
  X,
} from 'lucide-react-native';
import { getServices } from '../services';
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
import { MonoLabel } from '../components/ui/MonoLabel';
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
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restLeftSec, setRestLeftSec] = useState(0);
  const [restRunning, setRestRunning] = useState(false);
  const [prevPerfMap, setPrevPerfMap] = useState<Record<string, LastExercisePerformance | null>>({});

  // Exercise picker modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerResults, setPickerResults] = useState<Exercise[]>([]);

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
      s = await svc.workouts.startSession(null, 'Allenamento Libero');
    }
    setSession(s);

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

  // Elapsed session timer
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

  // Automatic rest timer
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

  // Picker search
  useEffect(() => {
    if (!pickerOpen) return;
    getServices()
      .exercises.search({ query: pickerQuery, limit: 35 })
      .then(setPickerResults)
      .catch(() => {});
  }, [pickerOpen, pickerQuery]);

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
      setRestLeftSec(saved.restSeconds || 90);
      setRestRunning(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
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

  const addExercise = async (ex: Exercise) => {
    if (!session) return;
    const svc = getServices();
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
    setPickerOpen(false);
    setPickerQuery('');
  };

  const handleFinish = () => {
    if (!session) return;
    const doneCount = session.sets.filter((s) => s.completed).length;
    Alert.alert(
      'Concludi allenamento',
      doneCount > 0
        ? `Hai completato ${doneCount} serie. Vuoi salvare la sessione?`
        : 'Nessuna serie marcata come completata. Vuoi salvare comunque?',
      [
        { text: 'Annulla', style: 'cancel' },
        {
          text: 'Salva e chiudi',
          onPress: async () => {
            await getServices().workouts.finishSession(session.id);
            nav.goBack();
          },
        },
      ]
    );
  };

  const handleDiscard = () => {
    if (!session) return;
    Alert.alert('Elimina sessione', 'Tutti i dati di questa sessione attiva verranno rimossi.', [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: async () => {
          await getServices().workouts.discardSession(session.id);
          nav.goBack();
        },
      },
    ]);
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
      {/* Barra superiore telemetrica */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.sessionName} numberOfLines={1}>
            {session.name}
          </Text>
          <Text style={styles.liveStats}>
            {formatDuration(elapsedSec)} · {Math.round(totalVolume).toLocaleString('it-IT')} kg vol.
          </Text>
        </View>
        <View style={styles.topBtns}>
          <Pressable onPress={handleDiscard} style={styles.discardBtn} accessibilityLabel="Scarta sessione">
            <Trash2 size={18} color={colors.danger} />
          </Pressable>
          <TactileButton label="Fine" compact onPress={handleFinish} />
        </View>
      </View>

      {/* Banner Timer Recupero Automatico */}
      {restRunning || restLeftSec > 0 ? (
        <View style={styles.restBanner}>
          <View style={styles.restLeft}>
            <Timer size={18} color={colors.accent} />
            <Text style={styles.restTime}>{formatDuration(restLeftSec)}</Text>
            <MonoLabel color={colors.accent}>RECUPERO</MonoLabel>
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
          const refWeight = group.sets.find((s) => s.weightKg > 0)?.weightKg ?? prevPerf?.weightKg ?? 40;
          return (
            <SurfaceCard key={group.exerciseId} style={styles.exCard}>
              <View style={styles.exHeader}>
                <View style={styles.exTitleWrap}>
                  <Text style={styles.exName}>{group.exerciseName}</Text>
                  <Text style={styles.prevHint}>
                    {prevPerf
                      ? `Prec: ${prevPerf.weightKg} kg × ${prevPerf.reps}${prevPerf.rpe ? ` (RPE ${prevPerf.rpe})` : ''}`
                      : 'Prima volta in questa app · imposta il carico'}
                  </Text>
                </View>
              </View>

              {/* Pulsante rapido sostituisci con equivalente */}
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
              >
                <ArrowLeftRight size={14} color={colors.secondary} />
                <Text style={styles.swapText}>Sostituisci con equivalente</Text>
              </Pressable>

              {/* Header colonne */}
              <View style={styles.colHeader}>
                <Text style={[styles.colLabel, { width: 28 }]}>#</Text>
                <Text style={[styles.colLabel, { flex: 1 }]}>KG</Text>
                <Text style={[styles.colLabel, { flex: 1 }]}>REPS</Text>
                <Text style={[styles.colLabel, { width: 46, textAlign: 'center' }]}>RPE</Text>
                <Text style={[styles.colLabel, { width: 44, textAlign: 'center' }]}>CED.</Text>
                <Text style={[styles.colLabel, { width: 48, textAlign: 'center' }]}>OK</Text>
              </View>

              {group.sets.map((s) => (
                <View key={s.id} style={[styles.setRow, s.completed && styles.setRowDone]}>
                  <Pressable onLongPress={() => removeSet(s.id)} style={styles.setNumBox}>
                    <Text style={styles.setNum}>{s.setNumber}</Text>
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
                    <Check size={18} color={s.completed ? colors.onAccent : colors.textMuted} strokeWidth={2.8} />
                  </Pressable>
                </View>
              ))}

              <Pressable onPress={() => addSetToGroup(group)} style={styles.addSetBtn}>
                <Plus size={15} color={colors.textSecondary} />
                <Text style={styles.addSetText}>Aggiungi serie</Text>
              </Pressable>
            </SurfaceCard>
          );
        })}

        <TactileButton
          label="Aggiungi Esercizio"
          variant="surface"
          icon={<Plus size={18} color={colors.textPrimary} />}
          onPress={() => setPickerOpen(true)}
        />
      </ScrollView>

      {/* Modal Selezione Esercizio */}
      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Aggiungi esercizio</Text>
            <Pressable onPress={() => setPickerOpen(false)} style={styles.closeBtn}>
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
          <View style={styles.searchBox}>
            <Search size={18} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Cerca in free-exercise-db..."
              placeholderTextColor={colors.textMuted}
              value={pickerQuery}
              onChangeText={setPickerQuery}
            />
          </View>
          <ScrollView contentContainerStyle={styles.pickerList}>
            {pickerResults.map((ex) => (
              <Pressable key={ex.id} onPress={() => addExercise(ex)} style={styles.pickerItem}>
                <Text style={styles.pickerName}>{ex.name}</Text>
                <Text style={styles.pickerMeta}>
                  {ex.primaryMuscles.join(', ')} · {ex.equipment ?? 'body only'}
                </Text>
              </Pressable>
            ))}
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
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface1,
    gap: spacing.md,
  },
  sessionName: {
    ...typography.section,
    maxWidth: 200,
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
  },
  exTitleWrap: {
    flex: 1,
    gap: 2,
  },
  exName: {
    ...typography.section,
    fontSize: 16,
  },
  prevHint: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  swapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.secondaryMuted,
    borderWidth: 1,
    borderColor: colors.secondaryBorder,
  },
  swapText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.secondary,
  },
  colHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  colLabel: {
    ...typography.monoLabel,
    fontSize: 10,
    color: colors.textMuted,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    borderRadius: radii.inner,
  },
  setRowDone: {
    backgroundColor: 'rgba(163, 230, 53, 0.06)',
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
    width: 46,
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
    width: 44,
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
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  checkBtn: {
    width: 48,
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
    borderRadius: radii.control,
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
    backgroundColor: colors.surface1,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 2,
  },
  pickerName: {
    ...typography.bodyMedium,
  },
  pickerMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    textTransform: 'capitalize',
  },
});
