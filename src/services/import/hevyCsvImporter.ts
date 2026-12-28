import type { Exercise, WorkoutSession, WorkoutSet } from '../../types/models';
import { createId } from '../../utils/id';
import { deduplicateNoteSegments } from '../../utils/text';
import {
  canonicalizeEquipment,
  extractEquipmentFromTitle,
  inferMuscleAndEquipmentFromName,
} from '../../utils/muscles';
import { classifyMovementPattern } from '../../utils/movementPattern';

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

// Mesi inglesi + italiani (abbreviati e interi)
const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  gen: 0,
  gennaio: 0,
  feb: 1,
  february: 1,
  febbraio: 1,
  mar: 2,
  march: 2,
  marzo: 2,
  apr: 3,
  april: 3,
  aprile: 3,
  may: 4,
  mag: 4,
  maggio: 4,
  jun: 5,
  june: 5,
  giu: 5,
  giugno: 5,
  jul: 6,
  july: 6,
  lug: 6,
  luglio: 6,
  aug: 7,
  august: 7,
  ago: 7,
  agosto: 7,
  sep: 8,
  sept: 8,
  september: 8,
  set: 8,
  settembre: 8,
  oct: 9,
  october: 9,
  ott: 9,
  ottobre: 9,
  nov: 10,
  november: 10,
  novembre: 10,
  dec: 11,
  december: 11,
  dic: 11,
  dicembre: 11,
};

/**
 * Parser CSV RFC-4180 robusto (gestisce BOM UTF-8, campi quotati con virgole, "" e CRLF/LF).
 * Preserva intatte tutte le emoji UTF-8.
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

function buildValidLocalDate(
  year: number,
  monthIdx: number,
  day: number,
  hour: number,
  min: number,
  sec = 0
): Date | null {
  if (
    year < 2000 ||
    year > 2100 ||
    monthIdx < 0 ||
    monthIdx > 11 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    min < 0 ||
    min > 59
  ) {
    return null;
  }
  const dt = new Date(year, monthIdx, day, hour, min, sec, 0);
  if (dt.getFullYear() !== year || dt.getMonth() !== monthIdx || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

/**
 * Parser esplicito date esportate da Hevy (nessun fallback silenzioso a `new Date()`!).
 * Supporta:
 * - "28 dic 2025, 18:14" / "14 Jul 2023, 09:30" / "14 ott 2025 09:30:00"
 * - "Dec 24, 2025, 18:14" / "Jul 14 2023, 09:30"
 * - "2025-12-28T18:14:00Z" / "2025-12-28 18:14" (ISO 8601)
 * - "28/12/2025 18:14" / "28-12-2025, 18:14"
 */
export function parseHevyDate(raw: string): Date | null {
  const s = (raw ?? '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;

  // 1) DD MMM YYYY, HH:mm(:ss)?  (es. "28 dic 2025, 18:14", "14 Jul 2023, 09:30", "1 ott 2025, 17:45")
  const dmyText =
    /^(\d{1,2})\s+([A-Za-zÀ-ÿ]+)\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (dmyText) {
    const day = Number(dmyText[1]);
    const monthKey = dmyText[2].toLowerCase().replace(/\.$/, '');
    const month = MONTH_MAP[monthKey] ?? MONTH_MAP[monthKey.slice(0, 3)];
    const year = Number(dmyText[3]);
    const hour = Number(dmyText[4]);
    const min = Number(dmyText[5]);
    const sec = dmyText[6] ? Number(dmyText[6]) : 0;
    if (month !== undefined) {
      return buildValidLocalDate(year, month, day, hour, min, sec);
    }
  }

  // 2) MMM DD, YYYY, HH:mm(:ss)?  (es. "Dec 24, 2025, 18:14")
  const mdyText =
    /^([A-Za-zÀ-ÿ]+)\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (mdyText) {
    const monthKey = mdyText[1].toLowerCase().replace(/\.$/, '');
    const month = MONTH_MAP[monthKey] ?? MONTH_MAP[monthKey.slice(0, 3)];
    const day = Number(mdyText[2]);
    const year = Number(mdyText[3]);
    const hour = Number(mdyText[4]);
    const min = Number(mdyText[5]);
    const sec = mdyText[6] ? Number(mdyText[6]) : 0;
    if (month !== undefined) {
      return buildValidLocalDate(year, month, day, hour, min, sec);
    }
  }

  // 3) ISO 8601 "YYYY-MM-DD[T ]HH:mm(:ss)?"
  const iso =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (iso) {
    // Se ha timezone esplicito (Z o +01:00) usa Date.parse, altrimenti costruisci data locale
    if (/[zZ]|[+-]\d{2}:\d{2}$/.test(s)) {
      const parsed = new Date(s);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    return buildValidLocalDate(
      Number(iso[1]),
      Number(iso[2]) - 1,
      Number(iso[3]),
      iso[4] ? Number(iso[4]) : 12,
      iso[5] ? Number(iso[5]) : 0,
      iso[6] ? Number(iso[6]) : 0
    );
  }

  // 4) DD/MM/YYYY HH:mm oppure DD-MM-YYYY, HH:mm
  const dmyNum =
    /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (dmyNum) {
    return buildValidLocalDate(
      Number(dmyNum[3]),
      Number(dmyNum[2]) - 1,
      Number(dmyNum[1]),
      dmyNum[4] ? Number(dmyNum[4]) : 12,
      dmyNum[5] ? Number(dmyNum[5]) : 0,
      dmyNum[6] ? Number(dmyNum[6]) : 0
    );
  }

  // 5) Solo data "DD MMM YYYY" senza orario
  const dmyNoTime = /^(\d{1,2})\s+([A-Za-zÀ-ÿ]+)\.?\s+(\d{4})$/.exec(s);
  if (dmyNoTime) {
    const monthKey = dmyNoTime[2].toLowerCase().replace(/\.$/, '');
    const month = MONTH_MAP[monthKey] ?? MONTH_MAP[monthKey.slice(0, 3)];
    if (month !== undefined) {
      return buildValidLocalDate(Number(dmyNoTime[3]), month, Number(dmyNoTime[1]), 12, 0, 0);
    }
  }

  return null;
}

function toNumber(raw: string | undefined, fallback = 0): number {
  if (!raw) return fallback;
  const n = parseFloat(raw.replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Parsa il CSV esportato da Hevy e raggruppa le righe per allenamento (`title` + `start_time`).
 * Non usa mai fallback silenzioso a `new Date()`.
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
    const startDt = parseHevyDate(g.startRaw);
    if (!startDt) {
      throw new Error(
        `Data start_time non riconosciuta per "${g.title}": "${g.startRaw}". Verifica il formato del CSV Hevy.`
      );
    }

    const parsedEnd = g.endRaw ? parseHevyDate(g.endRaw) : null;
    const fallbackDurationMin = Math.max(15, g.rows.length * 3);
    const endDt =
      parsedEnd && parsedEnd.getTime() > startDt.getTime()
        ? parsedEnd
        : new Date(startDt.getTime() + fallbackDurationMin * 60 * 1000);

    const durationSec = Math.max(60, Math.round((endDt.getTime() - startDt.getTime()) / 1000));
    const totalVolumeKg = Math.round(
      g.rows.reduce((acc, row) => acc + row.weightKg * row.reps, 0)
    );
    const notes = deduplicateNoteSegments(
      g.rows
        .map((x) => x.exerciseNotes.trim())
        .filter(Boolean)
        .join(' | ')
    );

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

function normalizeFullExerciseName(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractParenthesizedTags(raw: string): string[] {
  const tags: string[] = [];
  const regex = /\(([^)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    const norm = normalizeFullExerciseName(m[1] ?? '');
    if (norm) tags.push(norm);
  }
  return tags;
}

const EQUIPMENT_TOKENS = new Set([
  'barbell',
  'bilanciere',
  'dumbbell',
  'manubrio',
  'manubri',
  'cable',
  'cavo',
  'cavi',
  'pulley',
  'machine',
  'macchina',
  'macchinario',
  'band',
  'bands',
  'banda',
  'bande',
  'elastico',
  'kettlebell',
  'kettlebells',
  'plate',
  'disco',
  'suspension',
  'sospensione',
  'bodyweight',
  'corpo',
  'libero',
]);

/**
 * Chiave univoca esercizio = nome completo normalizzato (conservando ciò che è tra parentesi)
 * + attrezzatura canonica. Evita fusioni tra es. "Croci (Manubrio)" e "Croci (Macchina)".
 */
export function buildExerciseUniqueKey(name: string, equipment?: string | null): string {
  const eq = canonicalizeEquipment(
    equipment ?? extractEquipmentFromTitle(name) ?? inferMuscleAndEquipmentFromName(name).equipment
  );
  return `${normalizeFullExerciseName(name)}__${eq}`;
}

export function findMatchingExercise(title: string, catalog: Exercise[]): Exercise | null {
  const exact = title.trim().toLowerCase();
  const fullNorm = normalizeFullExerciseName(title);
  const incomingEquip = extractEquipmentFromTitle(title);
  const expectedEquip = canonicalizeEquipment(
    incomingEquip ?? inferMuscleAndEquipmentFromName(title).equipment
  );
  const incomingParens = extractParenthesizedTags(title);

  const equipmentMatches = (ex: Exercise): boolean => {
    const exEquip = canonicalizeEquipment(ex.equipment ?? extractEquipmentFromTitle(ex.name));
    if (incomingEquip != null) {
      return exEquip === expectedEquip;
    }
    return exEquip === expectedEquip || exEquip === 'other';
  };

  const parenModifiersConflict = (exName: string): boolean => {
    const exParens = extractParenthesizedTags(exName);
    if (incomingParens.length === 0 || exParens.length === 0) return false;
    return !incomingParens.some((t) => exParens.includes(t));
  };

  // 1) match esatto per nome + stessa attrezzatura
  const byExact = catalog.find(
    (e) => e.name.toLowerCase() === exact && equipmentMatches(e)
  );
  if (byExact) return byExact;

  // 2) match esatto normalizzato (mantenendo il contenuto tra parentesi!) + stessa attrezzatura
  const byNorm = catalog.find(
    (e) => normalizeFullExerciseName(e.name) === fullNorm && equipmentMatches(e)
  );
  if (byNorm) return byNorm;

  // 3) token overlap molto severo SOLO a parità di attrezzatura e senza conflitti tra parentesi
  const titleTokens = fullNorm.split(' ').filter((t) => t.length >= 3);
  if (titleTokens.length === 0) return null;
  const baseTitleTokens = titleTokens.filter((t) => !EQUIPMENT_TOKENS.has(t));

  let best: Exercise | null = null;
  let bestScore = 0;

  for (const ex of catalog) {
    if (!equipmentMatches(ex)) continue;
    if (parenModifiersConflict(ex.name)) continue;

    const exClean = normalizeFullExerciseName(ex.name);
    const exTokens = exClean.split(' ').filter((t) => t.length >= 3);
    if (exTokens.length === 0) continue;

    let overlap = 0;
    for (const t of titleTokens) {
      if (exTokens.includes(t)) overlap += 1;
    }

    if (incomingParens.length > 0 && baseTitleTokens.length > 0) {
      const hasBaseOverlap = baseTitleTokens.some((t) => exTokens.includes(t));
      if (!hasBaseOverlap) continue;
    }

    const coverage = overlap / Math.max(titleTokens.length, exTokens.length);
    if (coverage > bestScore) {
      bestScore = coverage;
      best = ex;
    }
  }

  return bestScore >= 0.85 ? best : null;
}

export async function importHevyCsvToDatabase(
  csvText: string,
  deps: {
    getAllExercises: () => Promise<Exercise[]>;
    createCustomExercise: (input: Omit<Exercise, 'id' | 'isCustom'>) => Promise<Exercise>;
    importSessionsBulk: (
      sessions: WorkoutSession[]
    ) => Promise<{ imported: number; skippedDuplicates: number; setsImported: number }>;
  },
  options?: { defaultGymName?: string }
): Promise<HevyImportSummary> {
  const parsedWorkouts = parseHevyCsv(csvText);
  if (parsedWorkouts.length === 0) {
    throw new Error('Nessun allenamento trovato nel file CSV selezionato.');
  }

  const catalog = await deps.getAllExercises();
  const resolvedCache = new Map<string, Exercise>();
  let exercisesMatched = 0;
  let exercisesCreated = 0;
  const gymName = options?.defaultGymName?.trim() || '';

  const sessionsToImport: WorkoutSession[] = [];

  for (const w of parsedWorkouts) {
    const sessionId = createId('hevy');
    const sets: WorkoutSet[] = [];
    const perExerciseCounter = new Map<string, number>();

    for (const row of w.rows) {
      const inferred = inferMuscleAndEquipmentFromName(row.exerciseTitle);
      const cacheKey = buildExerciseUniqueKey(row.exerciseTitle, inferred.equipment);
      let ex = resolvedCache.get(cacheKey);
      if (!ex) {
        const matched = findMatchingExercise(row.exerciseTitle, catalog);
        if (matched) {
          ex = matched;
          exercisesMatched += 1;
        } else {
          const pattern = classifyMovementPattern({
            name: row.exerciseTitle,
            primaryMuscles: [inferred.muscle],
            mechanic: null,
            force: null,
          });
          ex = await deps.createCustomExercise({
            name: row.exerciseTitle,
            force: null,
            level: 'intermediate',
            mechanic: pattern.startsWith('isolation_') || pattern === 'chest_isolation' ? 'isolation' : 'compound',
            equipment: inferred.equipment,
            primaryMuscles: [inferred.muscle],
            secondaryMuscles: inferred.secondary,
            instructions: [],
            category: 'strength',
            images: [],
            movementPattern: pattern,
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
        completedAt: w.startedAt,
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
      gymName,
      excludeFrom1RM: false,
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
