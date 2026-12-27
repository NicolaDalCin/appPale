import type { Exercise, WorkoutSession, WorkoutSet } from '../../types/models';
import { createId } from '../../utils/id';

export interface HevyImportSummary {
  workoutsImported: number;
  workoutsSkippedDuplicates: number;
  setsImported: number;
  exercisesMatched: number;
  exercisesCreated: number;
}

export interface ParsedHevyWorkout {
  title: string;
  startedAt: string; // ISO
  finishedAt: string; // ISO
  durationSec: number;
  totalVolumeKg: number;
  notes: string;
  rows: Array<{
    exerciseTitle: string;
    exerciseNotes: string;
    setIndex: number;
    setType: string;
    weightKg: number;
    reps: number;
    rpe: number | null;
  }>;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/**
 * Parser CSV RFC-4180 robusto (gestisce BOM UTF-8, campi quotati con virgole, "" e CRLF/LF).
 */
export function parseCsvRows(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(field.trim());
      if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(field.trim());
      if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      field = '';
    } else {
      field += ch;
    }
  }

  currentRow.push(field.trim());
  if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
  return rows;
}

/**
 * Parsa date esportate da Hevy, es. "27 Dec 2026, 18:14" oppure ISO.
 */
export function parseHevyDate(raw: string): Date | null {
  const s = (raw ?? '').trim();
  if (!s) return null;

  // Formato tipico Hevy: "14 Jul 2023, 09:30" o "14 Jul 2023, 09:30:00"
  const m = /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (m) {
    const day = Number(m[1]);
    const month = MONTH_MAP[m[2].toLowerCase()];
    const year = Number(m[3]);
    const hour = Number(m[4]);
    const min = Number(m[5]);
    const sec = m[6] ? Number(m[6]) : 0;
    if (month !== undefined) {
      const dt = new Date(year, month, day, hour, min, sec, 0);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }

  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toNumber(raw: string | undefined, fallback = 0): number {
  if (!raw) return fallback;
  const n = parseFloat(raw.replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Parsa il CSV esportato da Hevy e raggruppa le righe per allenamento (`title` + `start_time`).
 */
export function parseHevyCsv(csvText: string): ParsedHevyWorkout[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => h.toLowerCase().trim());
  const col = (name: string) => header.indexOf(name);

  const idxTitle = col('title');
  const idxStart = col('start_time');
  const idxEnd = col('end_time');
  const idxExercise = col('exercise_title');
  const idxNotes = col('exercise_notes');
  const idxSetIdx = col('set_index');
  const idxSetType = col('set_type');
  const idxWeight = col('weight_kg');
  const idxReps = col('reps');
  const idxRpe = col('rpe');

  if (idxExercise === -1 || idxStart === -1) {
    throw new Error('Formato CSV Hevy non valido: mancano le colonne obbligatorie.');
  }

  const groups = new Map<
    string,
    {
      title: string;
      startRaw: string;
      endRaw: string;
      rows: ParsedHevyWorkout['rows'];
    }
  >();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = (idxTitle >= 0 ? r[idxTitle] : '') || 'Allenamento Hevy';
    const startRaw = r[idxStart] ?? '';
    const endRaw = idxEnd >= 0 ? r[idxEnd] ?? '' : '';
    const exerciseTitle = r[idxExercise] ?? '';
    if (!exerciseTitle) continue;

    const key = `${title.trim().toLowerCase()}__${startRaw.trim()}`;
    if (!groups.has(key)) {
      groups.set(key, { title: title.trim(), startRaw, endRaw, rows: [] });
    }

    const rpeRaw = idxRpe >= 0 ? r[idxRpe] : '';
    const rpeNum = rpeRaw ? toNumber(rpeRaw, -1) : -1;

    groups.get(key)!.rows.push({
      exerciseTitle: exerciseTitle.trim(),
      exerciseNotes: idxNotes >= 0 ? r[idxNotes] ?? '' : '',
      setIndex: idxSetIdx >= 0 ? Math.max(0, Math.floor(toNumber(r[idxSetIdx], 0))) : 0,
      setType: (idxSetType >= 0 ? r[idxSetType] ?? 'normal' : 'normal').toLowerCase(),
      weightKg: Math.max(0, toNumber(idxWeight >= 0 ? r[idxWeight] : undefined, 0)),
      reps: Math.max(0, Math.round(toNumber(idxReps >= 0 ? r[idxReps] : undefined, 0))),
      rpe: rpeNum >= 1 && rpeNum <= 10 ? rpeNum : null,
    });
  }

  const workouts: ParsedHevyWorkout[] = [];

  for (const g of groups.values()) {
    const startDt = parseHevyDate(g.startRaw) ?? new Date();
    const endDt = parseHevyDate(g.endRaw) ?? new Date(startDt.getTime() + 45 * 60 * 1000);
    const durationSec = Math.max(60, Math.round((endDt.getTime() - startDt.getTime()) / 1000));
    const totalVolumeKg = Math.round(
      g.rows.reduce((acc, row) => acc + row.weightKg * row.reps, 0)
    );
    const notes = g.rows
      .map((x) => x.exerciseNotes.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(' | ');

    workouts.push({
      title: g.title,
      startedAt: startDt.toISOString(),
      finishedAt: endDt.toISOString(),
      durationSec,
      totalVolumeKg,
      notes,
      rows: g.rows,
    });
  }

  workouts.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return workouts;
}

function normalizeNameForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferMuscleAndEquip(title: string): { muscle: string; equipment: string } {
  const n = title.toLowerCase();
  let equipment = 'other';
  if (n.includes('barbell')) equipment = 'barbell';
  else if (n.includes('dumbbell')) equipment = 'dumbbell';
  else if (n.includes('cable')) equipment = 'cable';
  else if (n.includes('machine') || n.includes('smith') || n.includes('multipower')) equipment = 'machine';
  else if (n.includes('bodyweight') || n.includes('pull up') || n.includes('push up')) equipment = 'body only';

  let muscle = 'other';
  if (/bench|panca|chest|pec|fly|croci|push-?up/.test(n)) muscle = 'chest';
  else if (/lat|pull-?up|trazion|row|remat|pulley|t-bar/.test(n)) muscle = 'lats';
  else if (/squat|leg press|hack|quad|leg ext/.test(n)) muscle = 'quadriceps';
  else if (/deadlift|stacc|rdl|romanian|hip thrust|leg curl|glute|hamstring/.test(n)) muscle = 'hamstrings';
  else if (/shoulder|spall|overhead|military|lateral|alzate|arnold|face pull/.test(n)) muscle = 'shoulders';
  else if (/bicep|curl/.test(n)) muscle = 'biceps';
  else if (/tricep|pushdown|skull|french|dip/.test(n)) muscle = 'triceps';
  else if (/calv|polpacc/.test(n)) muscle = 'calves';
  else if (/ab|crunch|plank|addom/.test(n)) muscle = 'abdominals';
  return { muscle, equipment };
}

export function findMatchingExercise(title: string, catalog: Exercise[]): Exercise | null {
  const exact = title.trim().toLowerCase();
  const cleanTitle = normalizeNameForMatch(title);

  // 1) match esatto
  const byExact = catalog.find((e) => e.name.toLowerCase() === exact);
  if (byExact) return byExact;

  // 2) match esatto normalizzato (senza "(Barbell)", "(Machine)", ecc.)
  const byNorm = catalog.find((e) => normalizeNameForMatch(e.name) === cleanTitle);
  if (byNorm) return byNorm;

  // 3) token overlap con soglia severa
  const titleTokens = cleanTitle.split(' ').filter((t) => t.length >= 3);
  if (titleTokens.length === 0) return null;

  let best: Exercise | null = null;
  let bestScore = 0;

  for (const ex of catalog) {
    const exClean = normalizeNameForMatch(ex.name);
    const exTokens = exClean.split(' ').filter((t) => t.length >= 3);
    if (exTokens.length === 0) continue;

    let overlap = 0;
    for (const t of titleTokens) {
      if (exTokens.includes(t)) overlap += 1;
    }
    const coverage = overlap / Math.max(titleTokens.length, exTokens.length);
    if (coverage > bestScore) {
      bestScore = coverage;
      best = ex;
    }
  }

  return bestScore >= 0.72 ? best : null;
}

export async function importHevyCsvToDatabase(
  csvText: string,
  deps: {
    getAllExercises: () => Promise<Exercise[]>;
    createCustomExercise: (input: Omit<Exercise, 'id' | 'isCustom'>) => Promise<Exercise>;
    importSessionsBulk: (
      sessions: WorkoutSession[]
    ) => Promise<{ imported: number; skippedDuplicates: number; setsImported: number }>;
  }
): Promise<HevyImportSummary> {
  const parsedWorkouts = parseHevyCsv(csvText);
  if (parsedWorkouts.length === 0) {
    throw new Error('Nessun allenamento trovato nel file CSV selezionato.');
  }

  const catalog = await deps.getAllExercises();
  const resolvedCache = new Map<string, Exercise>();
  let exercisesMatched = 0;
  let exercisesCreated = 0;

  const sessionsToImport: WorkoutSession[] = [];

  for (const w of parsedWorkouts) {
    const sessionId = createId('hevy');
    const sets: WorkoutSet[] = [];
    const perExerciseCounter = new Map<string, number>();

    for (const row of w.rows) {
      const cacheKey = row.exerciseTitle.toLowerCase();
      let ex = resolvedCache.get(cacheKey);
      if (!ex) {
        const matched = findMatchingExercise(row.exerciseTitle, catalog);
        if (matched) {
          ex = matched;
          exercisesMatched += 1;
        } else {
          const inferred = inferMuscleAndEquip(row.exerciseTitle);
          ex = await deps.createCustomExercise({
            name: row.exerciseTitle,
            force: null,
            level: 'intermediate',
            mechanic: 'compound',
            equipment: inferred.equipment,
            primaryMuscles: [inferred.muscle],
            secondaryMuscles: [],
            instructions: [],
            category: 'strength',
            images: [],
          });
          catalog.push(ex);
          exercisesCreated += 1;
        }
        resolvedCache.set(cacheKey, ex);
      }

      const nextSetNum = (perExerciseCounter.get(ex.id) ?? 0) + 1;
      perExerciseCounter.set(ex.id, nextSetNum);

      sets.push({
        id: createId('hset'),
        sessionId,
        exerciseId: ex.id,
        exerciseName: ex.name,
        setNumber: row.setIndex > 0 ? row.setIndex + 1 : nextSetNum,
        weightKg: row.weightKg,
        reps: row.reps,
        rpe: row.rpe,
        isFailure: row.setType === 'failure',
        completed: true,
        restSeconds: 90,
        completedAt: w.finishedAt,
      });
    }

    sessionsToImport.push({
      id: sessionId,
      templateId: null,
      name: w.title,
      startedAt: w.startedAt,
      finishedAt: w.finishedAt,
      durationSec: w.durationSec,
      totalVolumeKg: w.totalVolumeKg,
      notes: w.notes,
      sets,
    });
  }

  const bulkResult = await deps.importSessionsBulk(sessionsToImport);
  return {
    workoutsImported: bulkResult.imported,
    workoutsSkippedDuplicates: bulkResult.skippedDuplicates,
    setsImported: bulkResult.setsImported,
    exercisesMatched,
    exercisesCreated,
  };
}
