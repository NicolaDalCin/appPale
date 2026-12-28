import type { Exercise, WorkoutSession } from '../../types/models';
import {
  RADAR_AXES,
  getMuscleGroupMeta,
  getPrimaryMuscleGroup,
  inferMuscleAndEquipmentFromName,
  mapRawMuscleToGroup,
  mapRawMuscleToRadarAxis,
  type MuscleGroupId,
  type RadarAxisId,
} from '../../utils/muscles';
import { classifyMovementPattern } from '../../utils/movementPattern';

export const SECONDARY_MUSCLE_WEIGHT = 0.3;

export interface HistoricalSetEntry {
  setId: string;
  sessionId: string;
  sessionName: string;
  sessionDate: string; // ISO string or YYYY-MM-DD
  gymName?: string;
  excludeFrom1RM?: boolean;
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  rpe: number | null;
  isFailure: boolean;
}

export interface ExerciseBaseline {
  exerciseId: string;
  maxWeightKg: number;
  bestE1RM: number;
  bestSetVolumeKg: number;
  hasHistory: boolean;
}

export type PRType = 'weight' | 'e1rm' | 'volume';

export interface PRReward {
  type: PRType;
  exerciseId: string;
  exerciseName: string;
  label: string;
  previousValue: number;
  newValue: number;
  deltaLabel: string;
}

export interface ExerciseSessionLog {
  sessionId: string;
  sessionName: string;
  dateKey: string; // YYYY-MM-DD
  gymName?: string;
  excludeFrom1RM?: boolean;
  maxWeightKg: number;
  totalVolumeKg: number;
  bestSetVolumeKg: number;
  bestE1RM: number;
  movingAvgE1RM: number;
  movingAvgWeightKg: number;
  movingAvgVolumeKg: number;
  sets: HistoricalSetEntry[];
}

export interface ExerciseAnalytics {
  exerciseId: string;
  sessionsCount: number;
  totalCompletedSets: number;
  maxWeightKg: number;
  maxWeightDate: string | null;
  maxSessionVolumeKg: number;
  maxSessionVolumeDate: string | null;
  maxSetVolumeKg: number;
  bestE1RM: number;
  bestE1RMDate: string | null;
  latestE1RM: number;
  sessionsChronological: ExerciseSessionLog[];
  sessionsRecentFirst: ExerciseSessionLog[];
}

export interface MuscleVolumeSlice {
  group: MuscleGroupId;
  label: string;
  shortLabel: string;
  color: string;
  directSets: number;
  indirectSets: number;
  weightedSets: number;
  percentage: number;
}

export interface ExerciseProgressionItem {
  exerciseId: string;
  exerciseName: string;
  gymName?: string;
  baselineE1RM: number;
  currentE1RM: number;
  deltaPct: number;
  deltaKg: number;
  sessionsCount: number;
}

export interface MuscleProgressionRow {
  group: MuscleGroupId;
  label: string;
  color: string;
  deltaPct: number;
  exercisesCount: number;
  sessionsCount: number;
  usedFallbackWindow: boolean;
  exerciseBreakdown: ExerciseProgressionItem[];
}

export type ProgressionWindowMonths = 1 | 3 | 6 | 12;

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function toDateKey(isoOrDate: string): string {
  return isoOrDate.slice(0, 10);
}

function subtractMonths(base: Date, months: number): Date {
  const target = new Date(base);
  const day = target.getDate();
  target.setDate(1);
  target.setMonth(target.getMonth() - months);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return target;
}

/**
 * Stima del massimale teorico (1RM) con formula di Epley.
 */
export function estimateE1RM(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  const r = Math.floor(reps);
  if (r <= 1) return round1(weightKg);
  return round1(weightKg * (1 + Math.min(r, 20) / 30));
}

function computeMovingAverage(values: number[], index: number, windowSize = 3): number {
  const start = Math.max(0, index - windowSize + 1);
  const slice = values.slice(start, index + 1);
  if (slice.length === 0) return 0;
  return round1(slice.reduce((acc, v) => acc + v, 0) / slice.length);
}

export function computeExerciseAnalytics(
  exerciseId: string,
  entries: HistoricalSetEntry[]
): ExerciseAnalytics {
  const bySession = new Map<string, HistoricalSetEntry[]>();
  for (const entry of entries) {
    if (entry.exerciseId !== exerciseId) continue;
    if (!bySession.has(entry.sessionId)) {
      bySession.set(entry.sessionId, []);
    }
    bySession.get(entry.sessionId)!.push(entry);
  }

  const rawSessions: Array<{
    sessionId: string;
    sessionName: string;
    dateKey: string;
    gymName: string;
    excludeFrom1RM: boolean;
    maxWeightKg: number;
    totalVolumeKg: number;
    bestSetVolumeKg: number;
    bestE1RM: number;
    sets: HistoricalSetEntry[];
  }> = [];

  for (const [sessionId, sets] of bySession.entries()) {
    const sortedSets = [...sets].sort((a, b) => a.setNumber - b.setNumber);
    const first = sortedSets[0];
    let maxWeightKg = 0;
    let totalVolumeKg = 0;
    let bestSetVolumeKg = 0;
    let bestE1RM = 0;

    for (const s of sortedSets) {
      const vol = Math.max(0, s.weightKg * s.reps);
      const e1 = estimateE1RM(s.weightKg, s.reps);
      totalVolumeKg += vol;
      if (s.weightKg > maxWeightKg) maxWeightKg = s.weightKg;
      if (vol > bestSetVolumeKg) bestSetVolumeKg = vol;
      if (e1 > bestE1RM) bestE1RM = e1;
    }

    rawSessions.push({
      sessionId,
      sessionName: first.sessionName,
      dateKey: toDateKey(first.sessionDate),
      gymName: first.gymName ?? '',
      excludeFrom1RM: Boolean(first.excludeFrom1RM),
      maxWeightKg: round1(maxWeightKg),
      totalVolumeKg: Math.round(totalVolumeKg),
      bestSetVolumeKg: Math.round(bestSetVolumeKg),
      bestE1RM: round1(bestE1RM),
      sets: sortedSets,
    });
  }

  rawSessions.sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const e1rms = rawSessions.map((s) => s.bestE1RM);
  const weights = rawSessions.map((s) => s.maxWeightKg);
  const volumes = rawSessions.map((s) => s.totalVolumeKg);

  let maxWeightKg = 0;
  let maxWeightDate: string | null = null;
  let maxSessionVolumeKg = 0;
  let maxSessionVolumeDate: string | null = null;
  let maxSetVolumeKg = 0;
  let bestE1RM = 0;
  let bestE1RMDate: string | null = null;
  let latestE1RM = 0;

  const sessionsChronological: ExerciseSessionLog[] = rawSessions.map((s, idx) => {
    if (s.maxWeightKg > maxWeightKg) {
      maxWeightKg = s.maxWeightKg;
      maxWeightDate = s.dateKey;
    }
    if (s.totalVolumeKg > maxSessionVolumeKg) {
      maxSessionVolumeKg = s.totalVolumeKg;
      maxSessionVolumeDate = s.dateKey;
    }
    if (s.bestSetVolumeKg > maxSetVolumeKg) {
      maxSetVolumeKg = s.bestSetVolumeKg;
    }
    if (!s.excludeFrom1RM) {
      if (s.bestE1RM > bestE1RM) {
        bestE1RM = s.bestE1RM;
        bestE1RMDate = s.dateKey;
      }
      if (s.bestE1RM > 0) {
        latestE1RM = s.bestE1RM;
      }
    }

    return {
      ...s,
      movingAvgE1RM: computeMovingAverage(e1rms, idx, 3),
      movingAvgWeightKg: computeMovingAverage(weights, idx, 3),
      movingAvgVolumeKg: Math.round(computeMovingAverage(volumes, idx, 3)),
    };
  });

  return {
    exerciseId,
    sessionsCount: sessionsChronological.length,
    totalCompletedSets: entries.filter((e) => e.exerciseId === exerciseId).length,
    maxWeightKg,
    maxWeightDate,
    maxSessionVolumeKg,
    maxSessionVolumeDate,
    maxSetVolumeKg,
    bestE1RM,
    bestE1RMDate,
    latestE1RM,
    sessionsChronological,
    sessionsRecentFirst: [...sessionsChronological].reverse(),
  };
}

/**
 * Rileva se una serie appena completata supera un record storico.
 * Se l'esercizio non ha ancora uno storico valido (`hasHistory === false`), non emette falsi PR.
 */
export function detectSetPRs(
  set: { exerciseId: string; exerciseName: string; weightKg: number; reps: number },
  baseline: ExerciseBaseline | undefined
): PRReward[] {
  if (!baseline || !baseline.hasHistory || set.weightKg <= 0 || set.reps <= 0) {
    return [];
  }

  const rewards: PRReward[] = [];
  const e1rm = estimateE1RM(set.weightKg, set.reps);
  const setVolume = Math.round(set.weightKg * set.reps);

  if (set.weightKg > baseline.maxWeightKg + 0.05) {
    const diff = round1(set.weightKg - baseline.maxWeightKg);
    rewards.push({
      type: 'weight',
      exerciseId: set.exerciseId,
      exerciseName: set.exerciseName,
      label: 'Nuovo peso max',
      previousValue: baseline.maxWeightKg,
      newValue: set.weightKg,
      deltaLabel: `+${diff} kg`,
    });
  }

  if (e1rm > baseline.bestE1RM + 0.1) {
    const diff = round1(e1rm - baseline.bestE1RM);
    rewards.push({
      type: 'e1rm',
      exerciseId: set.exerciseId,
      exerciseName: set.exerciseName,
      label: 'Nuovo 1RM stimato',
      previousValue: baseline.bestE1RM,
      newValue: e1rm,
      deltaLabel: `+${diff} kg`,
    });
  }

  if (setVolume > baseline.bestSetVolumeKg) {
    const diff = setVolume - baseline.bestSetVolumeKg;
    rewards.push({
      type: 'volume',
      exerciseId: set.exerciseId,
      exerciseName: set.exerciseName,
      label: 'Nuovo volume serie',
      previousValue: baseline.bestSetVolumeKg,
      newValue: setVolume,
      deltaLabel: `+${diff} kg`,
    });
  }

  return rewards;
}

export function updateBaselineWithSet(
  current: ExerciseBaseline | undefined,
  set: { exerciseId: string; weightKg: number; reps: number }
): ExerciseBaseline {
  const e1rm = estimateE1RM(set.weightKg, set.reps);
  const vol = Math.round(set.weightKg * set.reps);
  if (!current) {
    return {
      exerciseId: set.exerciseId,
      maxWeightKg: set.weightKg,
      bestE1RM: e1rm,
      bestSetVolumeKg: vol,
      hasHistory: set.weightKg > 0 && set.reps > 0,
    };
  }
  return {
    exerciseId: set.exerciseId,
    maxWeightKg: Math.max(current.maxWeightKg, set.weightKg),
    bestE1RM: Math.max(current.bestE1RM, e1rm),
    bestSetVolumeKg: Math.max(current.bestSetVolumeKg, vol),
    hasHistory: current.hasHistory || (set.weightKg > 0 && set.reps > 0),
  };
}

/**
 * Distribuzione delle serie allenate per distretto muscolare.
 * - Distretto primario unico: +1.0 serie
 * - Distretto secondario unico (non già tra i primari): +0.3 serie (es. panca -> Petto 1.0, Tricipiti 0.3)
 */
export function computeMuscleVolumeDistribution(
  sets: HistoricalSetEntry[],
  exerciseLookup: Map<string, Pick<Exercise, 'primaryMuscles' | 'secondaryMuscles'>>,
  rangeDays: number | null,
  now: Date = new Date(),
  secondaryWeight = SECONDARY_MUSCLE_WEIGHT
): MuscleVolumeSlice[] {
  const cutoffMs =
    rangeDays != null ? now.getTime() - rangeDays * 24 * 60 * 60 * 1000 : null;

  const totals = new Map<MuscleGroupId, { direct: number; indirect: number }>();

  for (const s of sets) {
    if (cutoffMs != null) {
      const t = new Date(s.sessionDate).getTime();
      if (Number.isNaN(t) || t < cutoffMs) continue;
    }

    const ex = exerciseLookup.get(s.exerciseId);
    if (!ex) continue;

    const primaryGroups = new Set<MuscleGroupId>();
    for (const m of ex.primaryMuscles) {
      primaryGroups.add(mapRawMuscleToGroup(m));
    }

    const secondaryGroups = new Set<MuscleGroupId>();
    for (const m of ex.secondaryMuscles) {
      const grp = mapRawMuscleToGroup(m);
      if (!primaryGroups.has(grp)) {
        secondaryGroups.add(grp);
      }
    }

    for (const grp of primaryGroups) {
      const curr = totals.get(grp) ?? { direct: 0, indirect: 0 };
      curr.direct += 1;
      totals.set(grp, curr);
    }

    for (const grp of secondaryGroups) {
      const curr = totals.get(grp) ?? { direct: 0, indirect: 0 };
      curr.indirect += 1;
      totals.set(grp, curr);
    }
  }

  let grandTotal = 0;
  const rows: MuscleVolumeSlice[] = [];

  for (const [group, counts] of totals.entries()) {
    const weighted = round1(counts.direct + counts.indirect * secondaryWeight);
    if (weighted <= 0) continue;
    grandTotal += weighted;
    const meta = getMuscleGroupMeta(group);
    rows.push({
      group,
      label: meta.label,
      shortLabel: meta.shortLabel,
      color: meta.color,
      directSets: counts.direct,
      indirectSets: counts.indirect,
      weightedSets: weighted,
      percentage: 0,
    });
  }

  rows.sort((a, b) => b.weightedSets - a.weightedSets);

  if (grandTotal > 0) {
    for (const r of rows) {
      r.percentage = round1((r.weightedSets / grandTotal) * 100);
    }
  }

  return rows;
}

/**
 * Calcola quali distretti muscolari sono migliorati di più basandosi SOLO su:
 * 1) 1RM stimato (`e1RM`) con media mobile (ultime 3 sedute) per assorbire giornate di fatica;
 * 2) Distretto PRINCIPALE dell'esercizio (i secondari non entrano mai nel calcolo 1RM);
 * 3) Confronto a parità di esercizio E palestra (gymName) escludendo le sedute marcate `excludeFrom1RM`;
 * 4) Filtro temporale rigoroso: mostra SOLO distretti con almeno 1 esercizio che ha ≥2 sedute valide nel periodo;
 * 5) Media aritmetica semplice delle variazioni % per singolo esercizio (mai media dei kg grezzi).
 */
export function computeMuscleProgression(
  sets: HistoricalSetEntry[],
  exerciseLookup: Map<string, Pick<Exercise, 'name' | 'primaryMuscles'>>,
  monthsWindow: ProgressionWindowMonths,
  now: Date = new Date()
): MuscleProgressionRow[] {
  const nowKey = toDateKey(now.toISOString());
  const cutoffDate = subtractMonths(now, monthsWindow);
  const cutoffKey = toDateKey(cutoffDate.toISOString());
  const graceStartKey = toDateKey(
    new Date(cutoffDate.getTime() - 21 * 24 * 60 * 60 * 1000).toISOString()
  );

  // Raggruppa per (exerciseId, gymKey) -> seduta -> bestE1RM
  const byBucketSession = new Map<
    string,
    {
      exerciseId: string;
      gymName: string;
      sessions: Map<string, { dateKey: string; bestE1RM: number; exerciseName: string }>;
    }
  >();

  for (const s of sets) {
    if (s.excludeFrom1RM) continue;
    const e1 = estimateE1RM(s.weightKg, s.reps);
    if (e1 <= 0) continue;

    const cleanGym = (s.gymName ?? '').trim();
    const bucketKey = `${s.exerciseId}::${cleanGym.toLowerCase()}`;
    if (!byBucketSession.has(bucketKey)) {
      byBucketSession.set(bucketKey, {
        exerciseId: s.exerciseId,
        gymName: cleanGym,
        sessions: new Map(),
      });
    }
    const bucket = byBucketSession.get(bucketKey)!;
    const existing = bucket.sessions.get(s.sessionId);
    const dateKey = toDateKey(s.sessionDate);
    if (!existing || e1 > existing.bestE1RM) {
      bucket.sessions.set(s.sessionId, {
        dateKey,
        bestE1RM: e1,
        exerciseName: s.exerciseName,
      });
    }
  }

  const byGroup = new Map<
    MuscleGroupId,
    { items: ExerciseProgressionItem[]; usedFallback: boolean; sessions: number }
  >();

  for (const bucket of byBucketSession.values()) {
    const exMeta = exerciseLookup.get(bucket.exerciseId);
    if (!exMeta || !exMeta.primaryMuscles?.length) continue;

    // SOLO muscolo primario
    const primaryGroup = mapRawMuscleToGroup(exMeta.primaryMuscles[0]);
    const timeline = Array.from(bucket.sessions.values()).sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    );

    const inWindowIndices: number[] = [];
    for (let i = 0; i < timeline.length; i++) {
      const dk = timeline[i].dateKey;
      if (dk >= cutoffKey && dk <= nowKey) {
        inWindowIndices.push(i);
      }
    }

    // Filtro temporale rigoroso: almeno 2 sedute valide effettivamente svolte nella finestra
    if (inWindowIndices.length < 2) continue;

    const rawValues = timeline.map((t) => t.bestE1RM);
    const smoothed = timeline.map((t, idx) => ({
      dateKey: t.dateKey,
      value: computeMovingAverage(rawValues, idx, 3),
    }));

    const currentIdx = inWindowIndices[inWindowIndices.length - 1];
    const currentPoint = smoothed[currentIdx];

    // Preferisci una baseline appena precedente al cutoff (entro 21 gg), altrimenti la prima seduta nella finestra
    let baselineIdx = -1;
    let usedFallback = false;
    for (let i = currentIdx - 1; i >= 0; i--) {
      const dk = smoothed[i].dateKey;
      if (dk <= cutoffKey && dk >= graceStartKey) {
        baselineIdx = i;
        break;
      }
    }
    if (baselineIdx === -1) {
      baselineIdx = inWindowIndices[0];
      usedFallback = true;
    }

    if (baselineIdx >= currentIdx) continue;
    const baselinePoint = smoothed[baselineIdx];
    if (baselinePoint.value <= 0) continue;

    const deltaKg = round1(currentPoint.value - baselinePoint.value);
    const deltaPct = round1((deltaKg / baselinePoint.value) * 100);

    const entry: ExerciseProgressionItem = {
      exerciseId: bucket.exerciseId,
      exerciseName: exMeta.name || timeline[0].exerciseName,
      gymName: bucket.gymName || undefined,
      baselineE1RM: baselinePoint.value,
      currentE1RM: currentPoint.value,
      deltaPct,
      deltaKg,
      sessionsCount: inWindowIndices.length,
    };

    const curr = byGroup.get(primaryGroup) ?? { items: [], usedFallback: false, sessions: 0 };
    curr.items.push(entry);
    curr.usedFallback = curr.usedFallback || usedFallback;
    curr.sessions += inWindowIndices.length;
    byGroup.set(primaryGroup, curr);
  }

  const results: MuscleProgressionRow[] = [];

  for (const [group, data] of byGroup.entries()) {
    if (data.items.length === 0) continue;
    // Media aritmetica delle variazioni % per singolo esercizio (mai media dei kg grezzi)
    const meanPct =
      data.items.reduce((acc, it) => acc + it.deltaPct, 0) / data.items.length;
    const meta = getMuscleGroupMeta(group);
    results.push({
      group,
      label: meta.label,
      color: meta.color,
      deltaPct: round1(meanPct),
      exercisesCount: data.items.length,
      sessionsCount: data.sessions,
      usedFallbackWindow: data.usedFallback,
      exerciseBreakdown: [...data.items].sort((a, b) => b.deltaPct - a.deltaPct),
    });
  }

  results.sort((a, b) => b.deltaPct - a.deltaPct);
  return results;
}

export interface RadarAxisDatum {
  axis: RadarAxisId;
  label: string;
  currentSets: number;
  previousSets: number;
  currentNorm: number; // 0..1
  previousNorm: number; // 0..1
}

export interface PeriodComparisonStats {
  workouts: number;
  durationSec: number;
  volumeKg: number;
  sets: number;
  prevWorkouts: number;
  prevDurationSec: number;
  prevVolumeKg: number;
  prevSets: number;
  deltaWorkouts: number | null;
  deltaDurationSec: number | null;
  deltaVolumeKg: number | null;
  deltaSets: number | null;
}

function getLocalEndOfDayMs(now: Date): number {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return end.getTime();
}

function accumulateAxisWeights(
  sets: HistoricalSetEntry[],
  exerciseLookup: Map<string, Pick<Exercise, 'name' | 'primaryMuscles' | 'secondaryMuscles' | 'mechanic' | 'force'>>,
  startMs: number | null,
  endMs: number | null
): Record<RadarAxisId, number> {
  const acc: Record<RadarAxisId, number> = {
    back: 0,
    chest: 0,
    abs: 0,
    shoulders: 0,
    arms: 0,
    legs: 0,
  };

  for (const s of sets) {
    const t = new Date(s.sessionDate).getTime();
    if (Number.isNaN(t)) continue;
    if (endMs != null && t > endMs) continue;
    if (startMs != null && t < startMs) continue;

    let ex = exerciseLookup.get(s.exerciseId);
    if (!ex) {
      const inferred = inferMuscleAndEquipmentFromName(s.exerciseName);
      ex = {
        name: s.exerciseName,
        primaryMuscles: [inferred.muscle],
        secondaryMuscles: inferred.secondary,
        mechanic: null,
        force: null,
      };
    }

    const pattern = classifyMovementPattern(ex);
    const primaryAxis = mapRawMuscleToRadarAxis(ex.primaryMuscles[0]);

    // Muscolo primario sempre 1.0 serie (un solo contributo per asse)
    acc[primaryAxis] += 1.0;

    // Contributi secondari realistici in base al pattern motorio:
    // - Spinte petto (panca, inclinata, chest press): tricipiti/braccia esclusi (stimolo diretto trascurabile per conteggio serie braccia)
    // - Spinte verticali spalle: braccia +0.25
    // - Tirate schiena (row, lat, trazioni): braccia +0.25, spalle +0.25
    // - Hinge/stacchi: schiena +0.35
    // - Isolamenti / squat / core: nessun secondario aggiuntivo
    if (pattern === 'horizontal_push' || pattern === 'incline_push' || pattern === 'decline_push') {
      if (primaryAxis !== 'shoulders') acc.shoulders += 0.25;
    } else if (pattern === 'vertical_push') {
      if (primaryAxis !== 'arms') acc.arms += 0.25;
    } else if (pattern === 'horizontal_pull' || pattern === 'vertical_pull') {
      if (primaryAxis !== 'arms') acc.arms += 0.25;
      if (primaryAxis !== 'shoulders') acc.shoulders += 0.25;
    } else if (pattern === 'hinge') {
      if (primaryAxis !== 'back') acc.back += 0.35;
    }
  }

  for (const key of Object.keys(acc) as RadarAxisId[]) {
    acc[key] = round1(acc[key]);
  }
  return acc;
}

/**
 * Calcola la distribuzione su 6 assi (Schiena, Petto, Addome, Spalle, Braccia, Gambe)
 * per periodo Attuale vs Precedente con normalizzazione condivisa 0..1.
 */
export function computeRadarMuscleDistribution(
  sets: HistoricalSetEntry[],
  exerciseLookup: Map<
    string,
    Pick<Exercise, 'name' | 'primaryMuscles' | 'secondaryMuscles' | 'mechanic' | 'force'>
  >,
  rangeDays: number | null,
  now: Date = new Date()
): RadarAxisDatum[] {
  const endMs = rangeDays != null ? getLocalEndOfDayMs(now) : null;
  const currentStartMs =
    rangeDays != null && endMs != null ? endMs - rangeDays * 24 * 60 * 60 * 1000 + 1 : null;
  const current = accumulateAxisWeights(sets, exerciseLookup, currentStartMs, endMs);

  const previous: Record<RadarAxisId, number> =
    rangeDays != null && currentStartMs != null
      ? accumulateAxisWeights(
          sets,
          exerciseLookup,
          currentStartMs - rangeDays * 24 * 60 * 60 * 1000,
          currentStartMs - 1
        )
      : { back: 0, chest: 0, abs: 0, shoulders: 0, arms: 0, legs: 0 };

  const maxVal = Math.max(
    1,
    ...RADAR_AXES.map((a) => Math.max(current[a.id], previous[a.id]))
  );

  return RADAR_AXES.map((axis) => ({
    axis: axis.id,
    label: axis.label,
    currentSets: current[axis.id],
    previousSets: previous[axis.id],
    currentNorm: Math.min(1, current[axis.id] / maxVal),
    previousNorm: Math.min(1, previous[axis.id] / maxVal),
  }));
}

/**
 * Calcola i 4 KPI del periodo selezionato (Allenamenti, Durata, Volume, Serie)
 * con delta rispetto al periodo precedente di uguale durata.
 */
export function computePeriodComparisonStats(
  sessions: WorkoutSession[],
  rangeDays: number | null,
  now: Date = new Date()
): PeriodComparisonStats {
  const endMs = rangeDays != null ? getLocalEndOfDayMs(now) : null;
  const startMs =
    rangeDays != null && endMs != null ? endMs - rangeDays * 24 * 60 * 60 * 1000 + 1 : null;
  const prevStartMs =
    rangeDays != null && startMs != null ? startMs - rangeDays * 24 * 60 * 60 * 1000 : null;

  let workouts = 0;
  let durationSec = 0;
  let volumeKg = 0;
  let sets = 0;

  let prevWorkouts = 0;
  let prevDurationSec = 0;
  let prevVolumeKg = 0;
  let prevSets = 0;

  for (const s of sessions) {
    const dateStr = s.startedAt || s.finishedAt;
    if (!dateStr) continue;
    const t = new Date(dateStr).getTime();
    if (Number.isNaN(t)) continue;
    if (endMs != null && t > endMs) continue;
    const completedSets = s.sets.filter((x) => x.completed).length;

    if (startMs == null || t >= startMs) {
      workouts += 1;
      durationSec += s.durationSec;
      volumeKg += s.totalVolumeKg;
      sets += completedSets;
    } else if (prevStartMs != null && t >= prevStartMs && t < startMs) {
      prevWorkouts += 1;
      prevDurationSec += s.durationSec;
      prevVolumeKg += s.totalVolumeKg;
      prevSets += completedSets;
    }
  }

  const hasComparison = rangeDays != null;
  return {
    workouts,
    durationSec,
    volumeKg: Math.round(volumeKg),
    sets,
    prevWorkouts,
    prevDurationSec,
    prevVolumeKg: Math.round(prevVolumeKg),
    prevSets,
    deltaWorkouts: hasComparison ? workouts - prevWorkouts : null,
    deltaDurationSec: hasComparison ? durationSec - prevDurationSec : null,
    deltaVolumeKg: hasComparison ? Math.round(volumeKg - prevVolumeKg) : null,
    deltaSets: hasComparison ? sets - prevSets : null,
  };
}
