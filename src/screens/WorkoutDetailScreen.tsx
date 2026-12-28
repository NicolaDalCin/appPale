import React, { useCallback, useMemo, useState } from 'react';
import {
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
  BookmarkPlus,
  ChevronRight,
  Flame,
  Pencil,
  Play,
  Trash2,
  X,
} from 'lucide-react-native';
import { getServices } from '../services';
import type {
  Exercise,
  TemplateExercise,
  WorkoutSession,
  WorkoutSet,
} from '../types/models';
import { createId } from '../utils/id';
import { deduplicateNoteSegments } from '../utils/text';
import {
  formatDurationHuman,
  formatItalianDate,
  toLocalDateString,
} from '../utils/exifDate';
import { estimateE1RM } from '../services/analytics/progressionEngine';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ExerciseThumbnail } from '../components/exercises/ExerciseThumbnail';
import { useToast } from '../components/ui/Toast';
import { useConfirm } from '../components/ui/ConfirmDialog';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'WorkoutDetail'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

export function WorkoutDetailScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const { showToast } = useToast();
  const { confirm, confirmChoice } = useConfirm();
  const [session, setSession] = useState<WorkoutSession | null>(route.params.session ?? null);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());
  const [repeating, setRepeating] = useState(false);

  // Salva come scheda modal
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);

  // Modifica metadati sessione modal
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editGym, setEditGym] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editExclude1RM, setEditExclude1RM] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);

  const load = useCallback(async () => {
    const svc = getServices();
    const [s, list] = await Promise.all([
      svc.workouts.getSessionById(route.params.sessionId),
      svc.exercises.search({ limit: 2000 }),
    ]);
    if (s) setSession(s);
    const map = new Map<string, Exercise>();
    for (const e of list) map.set(e.id, e);
    setExerciseMap(map);
  }, [route.params.sessionId]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const groups = useMemo(() => {
    if (!session) return [];
    const order: string[] = [];
    const byId = new Map<string, { exerciseId: string; exerciseName: string; sets: WorkoutSet[] }>();
    const sourceSets = session.sets.some((s) => s.completed)
      ? session.sets.filter((s) => s.completed)
      : session.sets;

    for (const s of sourceSets) {
      if (!byId.has(s.exerciseId)) {
        order.push(s.exerciseId);
        byId.set(s.exerciseId, {
          exerciseId: s.exerciseId,
          exerciseName: s.exerciseName,
          sets: [],
        });
      }
      byId.get(s.exerciseId)!.sets.push(s);
    }
    return order.map((id) => byId.get(id)!);
  }, [session]);

  const handleRepeat = async () => {
    if (!session) return;
    setRepeating(true);
    try {
      const svc = getServices();
      const active = await svc.workouts.getActiveSession();
      if (active) {
        const choice = await confirmChoice({
          title: 'Sessione già attiva',
          message: `Hai già "${active.name}" in corso. Vuoi riprenderla o sostituirla?`,
          secondaryActionLabel: 'Riprendi attuale',
          confirmLabel: 'Sostituisci',
          destructive: true,
        });
        if (choice === 'secondary') {
          nav.navigate('ActiveWorkout', { sessionId: active.id });
          return;
        }
        if (choice !== 'confirm') return;
        await svc.workouts.discardSession(active.id);
      }
      const next = await svc.workouts.startSessionFromPastSession(session.id);
      nav.navigate('ActiveWorkout', { sessionId: next.id });
    } catch (e) {
      showToast({
        title: 'Errore avvio sessione',
        subtitle: e instanceof Error ? e.message : undefined,
        type: 'error',
      });
    } finally {
      setRepeating(false);
    }
  };

  const openSaveTemplate = () => {
    if (!session) return;
    setTplName(session.name);
    setSaveTplOpen(true);
  };

  const handleSaveTemplate = async () => {
    if (!session || groups.length === 0) return;
    const cleanName = tplName.trim();
    if (!cleanName) {
      showToast({ title: 'Nome richiesto', type: 'warning' });
      return;
    }
    setSavingTpl(true);
    try {
      const templateId = createId('tpl');
      const exercises: TemplateExercise[] = groups.map((g, idx) => {
        const repsList = g.sets.map((s) => s.reps).filter((r) => r > 0);
        const minR = repsList.length > 0 ? Math.min(...repsList) : 8;
        const maxR = repsList.length > 0 ? Math.max(...repsList) : 12;
        const targetReps = minR === maxR ? String(minR) : `${minR}-${maxR}`;
        return {
          id: createId('tple'),
          templateId,
          exerciseId: g.exerciseId,
          exerciseName: g.exerciseName,
          sortOrder: idx,
          targetSets: Math.max(1, g.sets.length),
          targetReps,
          restSeconds: g.sets[0]?.restSeconds || 90,
        };
      });

      await getServices().workouts.saveTemplate({
        id: templateId,
        name: cleanName,
        description: deduplicateNoteSegments(session.notes) || `Creata da "${session.name}"`,
        estimatedMinutes: Math.max(20, Math.round((session.durationSec || 3000) / 60)),
        exercises,
      });
      setSaveTplOpen(false);
      showToast({ title: 'Scheda salvata', subtitle: cleanName });
    } catch (e) {
      showToast({
        title: 'Errore salvataggio scheda',
        subtitle: e instanceof Error ? e.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingTpl(false);
    }
  };

  const openEditMeta = () => {
    if (!session) return;
    setEditTitle(session.name);
    const baseDate = session.startedAt ? new Date(session.startedAt) : new Date();
    setEditDate(Number.isNaN(baseDate.getTime()) ? toLocalDateString() : toLocalDateString(baseDate));
    setEditGym(session.gymName ?? '');
    setEditNotes(deduplicateNoteSegments(session.notes));
    setEditExclude1RM(Boolean(session.excludeFrom1RM));
    setEditOpen(true);
  };

  const handleSaveMeta = async () => {
    if (!session) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate.trim())) {
      showToast({ title: 'Data non valida', subtitle: 'Usa AAAA-MM-GG.', type: 'warning' });
      return;
    }
    setSavingMeta(true);
    try {
      const updated = await getServices().workouts.updateSessionMetadata(session.id, {
        name: editTitle.trim() || session.name,
        dateKey: editDate.trim(),
        gymName: editGym.trim(),
        notes: deduplicateNoteSegments(editNotes.trim()),
        excludeFrom1RM: editExclude1RM,
      });
      setSession(updated);
      setEditOpen(false);
      showToast({ title: 'Allenamento aggiornato' });
    } catch (e) {
      showToast({
        title: 'Errore aggiornamento',
        subtitle: e instanceof Error ? e.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingMeta(false);
    }
  };

  const handleDelete = async () => {
    if (!session) return;
    const ok = await confirm({
      title: 'Elimina allenamento',
      message: `Vuoi eliminare definitivamente "${session.name}"?`,
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().workouts.discardSession(session.id);
    showToast({ title: 'Allenamento eliminato', type: 'info' });
    nav.goBack();
  };

  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.muted}>Caricamento...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const completedCount = session.sets.filter((s) => s.completed).length;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header con azioni Modifica / Elimina */}
        <View style={styles.headerRow}>
          <View style={styles.headerBlock}>
            <Text style={styles.title}>{session.name}</Text>
            <View style={styles.metaLine}>
              <Text style={styles.date}>
                {formatItalianDate((session.startedAt || session.finishedAt || '').slice(0, 10))}
              </Text>
              {session.gymName ? (
                <View style={styles.gymBadge}>
                  <Text style={styles.gymTxt}>{session.gymName}</Text>
                </View>
              ) : null}
              {session.excludeFrom1RM ? (
                <View style={styles.exclBadge}>
                  <Text style={styles.exclTxt}>Esclusa da 1RM</Text>
                </View>
              ) : null}
            </View>
            {session.notes ? (
              <Text style={styles.notesTxt}>{deduplicateNoteSegments(session.notes)}</Text>
            ) : null}
          </View>
          <View style={styles.headerBtns}>
            <Pressable
              onPress={openEditMeta}
              style={styles.iconActionBtn}
              hitSlop={6}
              accessibilityLabel="Modifica data, palestra o titolo"
            >
              <Pencil size={17} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={handleDelete}
              style={[styles.iconActionBtn, styles.iconDangerBtn]}
              hitSlop={6}
              accessibilityLabel="Elimina allenamento"
            >
              <Trash2 size={17} color={colors.danger} />
            </Pressable>
          </View>
        </View>

        {/* KPI strip */}
        <View style={styles.kpiRow}>
          <SurfaceCard style={styles.kpi}>
            <Text style={styles.kpiLbl}>Tempo</Text>
            <Text style={styles.kpiVal}>{formatDurationHuman(session.durationSec)}</Text>
          </SurfaceCard>
          <SurfaceCard style={styles.kpi}>
            <Text style={styles.kpiLbl}>Volume</Text>
            <Text style={styles.kpiVal}>
              {session.totalVolumeKg.toLocaleString('it-IT')} kg
            </Text>
          </SurfaceCard>
          <SurfaceCard style={styles.kpi}>
            <Text style={styles.kpiLbl}>Serie</Text>
            <Text style={styles.kpiVal}>{completedCount || session.sets.length}</Text>
          </SurfaceCard>
        </View>

        {/* Azioni rapide */}
        <View style={styles.actionsRow}>
          <TactileButton
            label="Ripeti allenamento"
            loading={repeating}
            icon={<Play size={16} color={colors.onAccent} fill={colors.onAccent} />}
            onPress={handleRepeat}
            style={{ flex: 1 }}
          />
          <TactileButton
            label="Salva scheda"
            variant="surface"
            icon={<BookmarkPlus size={16} color={colors.secondary} />}
            onPress={openSaveTemplate}
          />
        </View>

        {/* Lista esercizi e tabella serie */}
        {groups.map((g) => (
          <SurfaceCard key={g.exerciseId} style={styles.exCard}>
            <Pressable
              onPress={() =>
                nav.navigate('ExerciseDetail', {
                  exerciseId: g.exerciseId,
                  exercise: exerciseMap.get(g.exerciseId),
                })
              }
              style={({ pressed }) => [styles.exHeader, pressed && { opacity: 0.76 }]}
            >
              <ExerciseThumbnail
                exercise={exerciseMap.get(g.exerciseId)}
                size={44}
                shape="circle"
              />
              <Text style={styles.exName} numberOfLines={2}>
                {g.exerciseName}
              </Text>
              <ChevronRight size={17} color={colors.textMuted} />
            </Pressable>

            <View style={styles.tableHeader}>
              <Text style={[styles.th, { width: 32 }]}>Serie</Text>
              <Text style={[styles.th, { flex: 1 }]}>Carico × Rip</Text>
              <Text style={[styles.th, { width: 66 }]}>Tipo</Text>
              <Text style={[styles.th, { width: 38, textAlign: 'center' }]}>RPE</Text>
              <Text style={[styles.th, { width: 58, textAlign: 'right' }]}>1RM</Text>
            </View>

            <View style={styles.setsCol}>
              {g.sets.map((s, idx) => (
                <View key={s.id} style={styles.setRow}>
                  <Text style={styles.setNum}>S{idx + 1}</Text>
                  <Text style={styles.setPerf}>
                    {s.weightKg} kg × {s.reps}
                  </Text>
                  <View style={styles.typeCell}>
                    {s.isFailure ? (
                      <View style={styles.failPill}>
                        <Flame size={11} color={colors.warning} />
                        <Text style={styles.failTxt}>Ced.</Text>
                      </View>
                    ) : (
                      <Text style={styles.normTxt}>Norm.</Text>
                    )}
                  </View>
                  <Text style={styles.rpeCell}>{s.rpe != null ? s.rpe : '-'}</Text>
                  <Text style={styles.e1rm}>
                    {estimateE1RM(s.weightKg, s.reps)} kg
                  </Text>
                </View>
              ))}
            </View>
          </SurfaceCard>
        ))}
      </ScrollView>

      {/* Modale Salva come scheda */}
      <Modal
        visible={saveTplOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSaveTplOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialogCard}>
            <View style={styles.dialogHeader}>
              <Text style={styles.dialogTitle}>Salva come scheda</Text>
              <Pressable onPress={() => setSaveTplOpen(false)} hitSlop={8}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLbl}>Nome scheda</Text>
              <TextInput
                style={styles.fieldInput}
                value={tplName}
                onChangeText={setTplName}
                placeholder="Es. Upper A"
                placeholderTextColor={colors.textMuted}
                autoFocus
              />
            </View>
            <TactileButton
              label="Salva routine"
              loading={savingTpl}
              onPress={handleSaveTemplate}
            />
          </View>
        </View>
      </Modal>

      {/* Modale Modifica metadati sessione */}
      <Modal
        visible={editOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetCard}>
            <View style={styles.dialogHeader}>
              <Text style={styles.dialogTitle}>Modifica allenamento</Text>
              <Pressable onPress={() => setEditOpen(false)} hitSlop={8}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetBody}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLbl}>Titolo</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={editTitle}
                  onChangeText={setEditTitle}
                />
              </View>
              <View style={styles.twoCol}>
                <View style={{ width: 132, gap: 6 }}>
                  <Text style={styles.fieldLbl}>Data</Text>
                  <TextInput
                    style={[styles.fieldInput, typography.tabular]}
                    value={editDate}
                    onChangeText={setEditDate}
                    placeholder="2026-12-28"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.fieldLbl}>Palestra</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editGym}
                    onChangeText={setEditGym}
                    placeholder="Es. McFIT, FitUp"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLbl}>Note</Text>
                <TextInput
                  style={[styles.fieldInput, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
                  value={editNotes}
                  onChangeText={setEditNotes}
                  multiline
                  placeholder="Note sessione..."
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
              <TactileButton
                label="Salva modifiche"
                loading={savingMeta}
                onPress={handleSaveMeta}
              />
            </ScrollView>
          </View>
        </View>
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
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerBlock: {
    flex: 1,
    gap: 4,
  },
  headerBtns: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
  },
  iconActionBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.control,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDangerBtn: {
    backgroundColor: colors.dangerMuted,
    borderColor: 'rgba(239, 68, 68, 0.28)',
  },
  title: {
    ...typography.display,
    fontSize: 24,
  },
  date: {
    fontSize: 13,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  notesTxt: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
    marginTop: 2,
  },
  gymBadge: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.sm,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  gymTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.secondary,
  },
  exclBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderRadius: radii.sm,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  exclTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.warning,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  kpi: {
    flex: 1,
    padding: spacing.md,
    gap: 2,
  },
  kpiLbl: {
    fontSize: 11,
    color: colors.textMuted,
  },
  kpiVal: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  exCard: {
    gap: spacing.sm + 2,
  },
  exHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  exName: {
    ...typography.section,
    flex: 1,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  th: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  setsCol: {
    gap: 6,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minHeight: 30,
  },
  setNum: {
    width: 32,
    fontSize: 12.5,
    fontWeight: '700',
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
  typeCell: {
    width: 66,
    alignItems: 'flex-start',
  },
  failPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderRadius: radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  failTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.warning,
  },
  normTxt: {
    fontSize: 11.5,
    color: colors.textMuted,
  },
  rpeCell: {
    width: 38,
    textAlign: 'center',
    fontSize: 12.5,
    color: colors.secondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  e1rm: {
    width: 58,
    textAlign: 'right',
    fontSize: 12.5,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  dialogCard: {
    backgroundColor: colors.surface1,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.lg,
    gap: spacing.md,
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    maxHeight: '85%',
  },
  sheetBody: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  dialogTitle: {
    ...typography.title,
    fontSize: 19,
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
});
