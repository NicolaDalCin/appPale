import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  LastExercisePerformance,
  TemplateExercise,
  WeeklyVolumePoint,
  WorkoutSession,
  WorkoutSet,
  WorkoutStats,
  WorkoutTemplate,
} from '../../../types/models';
import { createId } from '../../../utils/id';
import { toLocalDateString } from '../../../utils/exifDate';
import {
  estimateE1RM,
  updateBaselineWithSet,
  type ExerciseBaseline,
  type HistoricalSetEntry,
} from '../../analytics/progressionEngine';
import type { WorkoutRepository } from '../types';

interface TemplateRow {
  id: string;
  name: string;
  description: string;
  estimated_minutes: number;
  created_at: string;
  updated_at: string;
}

interface TemplateExerciseRow {
  id: string;
  template_id: string;
  exercise_id: string;
  exercise_name: string;
  sort_order: number;
  target_sets: number;
  target_reps: string;
  rest_seconds: number;
  biomechanics_profile_id: string | null;
}

interface SessionRow {
  id: string;
  template_id: string | null;
  name: string;
  started_at: string;
  finished_at: string | null;
  duration_sec: number;
  total_volume_kg: number;
  notes: string;
  gym_name?: string;
  exclude_from_1rm?: number;
}

interface SetRow {
  id: string;
  session_id: string;
  exercise_id: string;
  exercise_name: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  is_failure: number;
  completed: number;
  rest_seconds: number;
  completed_at: string | null;
}

function mapTemplateExercise(row: TemplateExerciseRow): TemplateExercise {
  return {
    id: row.id,
    templateId: row.template_id,
    exerciseId: row.exercise_id,
    exerciseName: row.exercise_name,
    sortOrder: row.sort_order,
    targetSets: row.target_sets,
    targetReps: row.target_reps,
    restSeconds: row.rest_seconds,
    biomechanicsProfileId: row.biomechanics_profile_id,
  };
}

function mapSet(row: SetRow): WorkoutSet {
  return {
    id: row.id,
    sessionId: row.session_id,
    exerciseId: row.exercise_id,
    exerciseName: row.exercise_name,
    setNumber: row.set_number,
    weightKg: row.weight_kg,
    reps: row.reps,
    rpe: row.rpe,
    isFailure: row.is_failure === 1,
    completed: row.completed === 1,
    restSeconds: row.rest_seconds,
    completedAt: row.completed_at,
  };
}

export class SqliteWorkoutRepository implements WorkoutRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async listTemplates(): Promise<WorkoutTemplate[]> {
    const rows = await this.db.getAllAsync<TemplateRow>(
      'SELECT * FROM workout_templates ORDER BY updated_at DESC'
    );
    const result: WorkoutTemplate[] = [];
    for (const row of rows) {
      const exRows = await this.db.getAllAsync<TemplateExerciseRow>(
        'SELECT * FROM workout_template_exercises WHERE template_id = ? ORDER BY sort_order ASC',
        [row.id]
      );
      result.push({
        id: row.id,
        name: row.name,
        description: row.description,
        estimatedMinutes: row.estimated_minutes,
        exercises: exRows.map(mapTemplateExercise),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    }
    return result;
  }

  async getTemplateById(id: string): Promise<WorkoutTemplate | null> {
    const row = await this.db.getFirstAsync<TemplateRow>(
      'SELECT * FROM workout_templates WHERE id = ?',
      [id]
    );
    if (!row) return null;
    const exRows = await this.db.getAllAsync<TemplateExerciseRow>(
      'SELECT * FROM workout_template_exercises WHERE template_id = ? ORDER BY sort_order ASC',
      [id]
    );
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      estimatedMinutes: row.estimated_minutes,
      exercises: exRows.map(mapTemplateExercise),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async saveTemplate(
    input: Omit<WorkoutTemplate, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<WorkoutTemplate> {
    const now = new Date().toISOString();
    const id = input.id ?? createId('tpl');
    const existing = await this.getTemplateById(id);
    const createdAt = existing?.createdAt ?? now;

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO workout_templates
          (id, name, description, estimated_minutes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, input.name.trim(), input.description.trim(), input.estimatedMinutes, createdAt, now]
      );
      await this.db.runAsync('DELETE FROM workout_template_exercises WHERE template_id = ?', [id]);
      for (let i = 0; i < input.exercises.length; i++) {
        const ex = input.exercises[i];
        await this.db.runAsync(
          `INSERT INTO workout_template_exercises
            (id, template_id, exercise_id, exercise_name, sort_order, target_sets, target_reps, rest_seconds, biomechanics_profile_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ex.id || createId('tple'),
            id,
            ex.exerciseId,
            ex.exerciseName,
            i,
            ex.targetSets,
            ex.targetReps,
            ex.restSeconds,
            ex.biomechanicsProfileId ?? null,
          ]
        );
      }
    });

    const saved = await this.getTemplateById(id);
    if (!saved) {
      throw new Error('Impossibile salvare la scheda.');
    }
    return saved;
  }

  async deleteTemplate(id: string): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM workout_template_exercises WHERE template_id = ?', [id]);
      await this.db.runAsync('DELETE FROM workout_templates WHERE id = ?', [id]);
    });
  }

  async startSession(template?: WorkoutTemplate | null, customName?: string): Promise<WorkoutSession> {
    const existingActive = await this.getActiveSession();
    if (existingActive) {
      return existingActive;
    }

    const sessionId = createId('ws');
    const startedAt = new Date().toISOString();
    const name = customName?.trim() || template?.name || 'Allenamento Libero';
    const profRow = await this.db.getFirstAsync<{ default_gym_name?: string }>(
      "SELECT default_gym_name FROM user_profile WHERE id = 'local_user'"
    );
    const gymName = profRow?.default_gym_name?.trim() ?? '';
    const sets: WorkoutSet[] = [];

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `INSERT INTO workout_sessions
          (id, template_id, name, started_at, finished_at, duration_sec, total_volume_kg, notes, gym_name, exclude_from_1rm)
         VALUES (?, ?, ?, ?, NULL, 0, 0, '', ?, 0)`,
        [sessionId, template?.id ?? null, name, startedAt, gymName]
      );

      if (template) {
        for (const ex of template.exercises) {
          const prev = await this.getLastPerformanceForExercise(ex.exerciseId);
          const defaultReps = parseInt(ex.targetReps.split('-')[0] || '10', 10) || 10;
          for (let s = 1; s <= ex.targetSets; s++) {
            const setObj: WorkoutSet = {
              id: createId('set'),
              sessionId,
              exerciseId: ex.exerciseId,
              exerciseName: ex.exerciseName,
              setNumber: s,
              weightKg: prev?.weightKg ?? 0,
              reps: prev?.reps ?? defaultReps,
              rpe: null,
              isFailure: false,
              completed: false,
              restSeconds: ex.restSeconds || 90,
              completedAt: null,
            };
            await this.db.runAsync(
              `INSERT INTO workout_sets
                (id, session_id, exercise_id, exercise_name, set_number, weight_kg, reps, rpe, is_failure, completed, rest_seconds, completed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 0, ?, NULL)`,
              [
                setObj.id,
                sessionId,
                setObj.exerciseId,
                setObj.exerciseName,
                setObj.setNumber,
                setObj.weightKg,
                setObj.reps,
                setObj.restSeconds,
              ]
            );
            sets.push(setObj);
          }
        }
      }
    });

    return {
      id: sessionId,
      templateId: template?.id ?? null,
      name,
      startedAt,
      finishedAt: null,
      durationSec: 0,
      totalVolumeKg: 0,
      notes: '',
      gymName,
      excludeFrom1RM: false,
      sets,
    };
  }

  async getActiveSession(): Promise<WorkoutSession | null> {
    const row = await this.db.getFirstAsync<SessionRow>(
      'SELECT * FROM workout_sessions WHERE finished_at IS NULL ORDER BY started_at DESC LIMIT 1'
    );
    if (!row) return null;
    return this.attachSets(row);
  }

  async getSessionById(id: string): Promise<WorkoutSession | null> {
    const row = await this.db.getFirstAsync<SessionRow>(
      'SELECT * FROM workout_sessions WHERE id = ?',
      [id]
    );
    if (!row) return null;
    return this.attachSets(row);
  }

  async listRecentSessions(limit = 20): Promise<WorkoutSession[]> {
    const rows = await this.db.getAllAsync<SessionRow>(
      'SELECT * FROM workout_sessions WHERE finished_at IS NOT NULL ORDER BY COALESCE(started_at, finished_at) DESC LIMIT ?',
      [limit]
    );
    const sessions: WorkoutSession[] = [];
    for (const row of rows) {
      sessions.push(await this.attachSets(row));
    }
    return sessions;
  }

  async upsertSet(set: WorkoutSet): Promise<WorkoutSet> {
    const completedAt = set.completed ? set.completedAt ?? new Date().toISOString() : null;
    await this.db.runAsync(
      `INSERT OR REPLACE INTO workout_sets
        (id, session_id, exercise_id, exercise_name, set_number, weight_kg, reps, rpe, is_failure, completed, rest_seconds, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        set.id,
        set.sessionId,
        set.exerciseId,
        set.exerciseName,
        set.setNumber,
        set.weightKg,
        set.reps,
        set.rpe,
        set.isFailure ? 1 : 0,
        set.completed ? 1 : 0,
        set.restSeconds,
        completedAt,
      ]
    );
    return { ...set, completedAt };
  }

  async deleteSet(setId: string): Promise<void> {
    await this.db.runAsync('DELETE FROM workout_sets WHERE id = ?', [setId]);
  }

  async replaceExerciseInSession(
    sessionId: string,
    oldExerciseId: string,
    newExerciseId: string,
    newExerciseName: string,
    suggestedWeightKg: number
  ): Promise<WorkoutSet[]> {
    await this.db.runAsync(
      `UPDATE workout_sets
       SET exercise_id = ?, exercise_name = ?,
           weight_kg = CASE WHEN completed = 0 THEN ? ELSE weight_kg END
       WHERE session_id = ? AND exercise_id = ?`,
      [newExerciseId, newExerciseName, suggestedWeightKg, sessionId, oldExerciseId]
    );
    const rows = await this.db.getAllAsync<SetRow>(
      'SELECT * FROM workout_sets WHERE session_id = ? ORDER BY rowid ASC',
      [sessionId]
    );
    return rows.map(mapSet);
  }

  async finishSession(sessionId: string, notes = ''): Promise<WorkoutSession> {
    const session = await this.getSessionById(sessionId);
    if (!session) throw new Error('Sessione non trovata.');

    const finishedAt = new Date().toISOString();
    const durationSec = Math.max(
      1,
      Math.round((new Date(finishedAt).getTime() - new Date(session.startedAt).getTime()) / 1000)
    );
    const totalVolumeKg = session.sets
      .filter((s) => s.completed)
      .reduce((acc, s) => acc + s.weightKg * s.reps, 0);

    await this.db.runAsync(
      `UPDATE workout_sessions
       SET finished_at = ?, duration_sec = ?, total_volume_kg = ?, notes = ?
       WHERE id = ?`,
      [finishedAt, durationSec, Math.round(totalVolumeKg), notes.trim(), sessionId]
    );

    return {
      ...session,
      finishedAt,
      durationSec,
      totalVolumeKg: Math.round(totalVolumeKg),
      notes: notes.trim(),
    };
  }

  async discardSession(sessionId: string): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM workout_sets WHERE session_id = ?', [sessionId]);
      await this.db.runAsync('DELETE FROM workout_sessions WHERE id = ?', [sessionId]);
    });
  }

  async getLastPerformanceForExercise(exerciseId: string): Promise<LastExercisePerformance | null> {
    const row = await this.db.getFirstAsync<{
      exercise_id: string;
      weight_kg: number;
      reps: number;
      rpe: number | null;
      is_failure: number;
      finished_at: string;
    }>(
      `SELECT ws.exercise_id, ws.weight_kg, ws.reps, ws.rpe, ws.is_failure, sess.finished_at
       FROM workout_sets ws
       JOIN workout_sessions sess ON sess.id = ws.session_id
       WHERE ws.exercise_id = ? AND ws.completed = 1 AND sess.finished_at IS NOT NULL
       ORDER BY sess.finished_at DESC, ws.weight_kg DESC, ws.reps DESC
       LIMIT 1`,
      [exerciseId]
    );
    if (!row) return null;
    return {
      exerciseId: row.exercise_id,
      weightKg: row.weight_kg,
      reps: row.reps,
      rpe: row.rpe,
      isFailure: row.is_failure === 1,
      sessionDate: row.finished_at,
    };
  }

  async getExerciseHistorySets(exerciseId: string): Promise<HistoricalSetEntry[]> {
    const rows = await this.db.getAllAsync<{
      id: string;
      session_id: string;
      session_name: string;
      session_date: string;
      gym_name: string;
      exclude_from_1rm: number;
      exercise_id: string;
      exercise_name: string;
      set_number: number;
      weight_kg: number;
      reps: number;
      rpe: number | null;
      is_failure: number;
    }>(
      `SELECT ws.id, ws.session_id, sess.name as session_name, COALESCE(sess.started_at, sess.finished_at) as session_date,
              COALESCE(sess.gym_name, '') as gym_name, COALESCE(sess.exclude_from_1rm, 0) as exclude_from_1rm,
              ws.exercise_id, ws.exercise_name, ws.set_number, ws.weight_kg, ws.reps, ws.rpe, ws.is_failure
       FROM workout_sets ws
       JOIN workout_sessions sess ON sess.id = ws.session_id
       WHERE ws.exercise_id = ? AND ws.completed = 1 AND sess.finished_at IS NOT NULL
       ORDER BY COALESCE(sess.started_at, sess.finished_at) ASC, ws.set_number ASC`,
      [exerciseId]
    );
    return rows.map((r) => ({
      setId: r.id,
      sessionId: r.session_id,
      sessionName: r.session_name,
      sessionDate: r.session_date,
      gymName: r.gym_name,
      excludeFrom1RM: r.exclude_from_1rm === 1,
      exerciseId: r.exercise_id,
      exerciseName: r.exercise_name,
      setNumber: r.set_number,
      weightKg: r.weight_kg,
      reps: r.reps,
      rpe: r.rpe,
      isFailure: r.is_failure === 1,
    }));
  }

  async getAllCompletedSetsWithDate(): Promise<HistoricalSetEntry[]> {
    const rows = await this.db.getAllAsync<{
      id: string;
      session_id: string;
      session_name: string;
      session_date: string;
      gym_name: string;
      exclude_from_1rm: number;
      exercise_id: string;
      exercise_name: string;
      set_number: number;
      weight_kg: number;
      reps: number;
      rpe: number | null;
      is_failure: number;
    }>(
      `SELECT ws.id, ws.session_id, sess.name as session_name, COALESCE(sess.started_at, sess.finished_at) as session_date,
              COALESCE(sess.gym_name, '') as gym_name, COALESCE(sess.exclude_from_1rm, 0) as exclude_from_1rm,
              ws.exercise_id, ws.exercise_name, ws.set_number, ws.weight_kg, ws.reps, ws.rpe, ws.is_failure
       FROM workout_sets ws
       JOIN workout_sessions sess ON sess.id = ws.session_id
       WHERE ws.completed = 1 AND sess.finished_at IS NOT NULL
       ORDER BY COALESCE(sess.started_at, sess.finished_at) ASC, ws.set_number ASC`
    );
    return rows.map((r) => ({
      setId: r.id,
      sessionId: r.session_id,
      sessionName: r.session_name,
      sessionDate: r.session_date,
      gymName: r.gym_name,
      excludeFrom1RM: r.exclude_from_1rm === 1,
      exerciseId: r.exercise_id,
      exerciseName: r.exercise_name,
      setNumber: r.set_number,
      weightKg: r.weight_kg,
      reps: r.reps,
      rpe: r.rpe,
      isFailure: r.is_failure === 1,
    }));
  }

  async getExerciseSummaryMap(): Promise<Record<string, ExerciseBaseline>> {
    const rows = await this.db.getAllAsync<{
      exercise_id: string;
      weight_kg: number;
      reps: number;
    }>(
      `SELECT ws.exercise_id, ws.weight_kg, ws.reps
       FROM workout_sets ws
       JOIN workout_sessions sess ON sess.id = ws.session_id
       WHERE ws.completed = 1 AND sess.finished_at IS NOT NULL AND ws.weight_kg > 0 AND ws.reps > 0`
    );
    const map: Record<string, ExerciseBaseline> = {};
    for (const r of rows) {
      map[r.exercise_id] = updateBaselineWithSet(map[r.exercise_id], {
        exerciseId: r.exercise_id,
        weightKg: r.weight_kg,
        reps: r.reps,
      });
    }
    return map;
  }

  async listRecentExerciseIds(limit = 12): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ exercise_id: string }>(
      `SELECT ws.exercise_id, MAX(COALESCE(sess.finished_at, sess.started_at)) as last_used
       FROM workout_sets ws
       JOIN workout_sessions sess ON sess.id = ws.session_id
       GROUP BY ws.exercise_id
       ORDER BY last_used DESC
       LIMIT ?`,
      [limit]
    );
    return rows.map((r) => r.exercise_id);
  }

  async importSessionsBulk(
    sessions: WorkoutSession[]
  ): Promise<{ imported: number; skippedDuplicates: number; setsImported: number }> {
    let imported = 0;
    let skippedDuplicates = 0;
    let setsImported = 0;

    await this.db.withTransactionAsync(async () => {
      for (const s of sessions) {
        const dup = await this.db.getFirstAsync<{ id: string }>(
          'SELECT id FROM workout_sessions WHERE LOWER(name) = LOWER(?) AND started_at = ? LIMIT 1',
          [s.name, s.startedAt]
        );
        if (dup) {
          skippedDuplicates += 1;
          continue;
        }

        await this.db.runAsync(
          `INSERT INTO workout_sessions
            (id, template_id, name, started_at, finished_at, duration_sec, total_volume_kg, notes, gym_name, exclude_from_1rm)
           VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            s.id,
            s.name,
            s.startedAt,
            s.finishedAt,
            s.durationSec,
            s.totalVolumeKg,
            s.notes,
            s.gymName?.trim() ?? '',
            s.excludeFrom1RM ? 1 : 0,
          ]
        );

        for (const set of s.sets) {
          await this.db.runAsync(
            `INSERT INTO workout_sets
              (id, session_id, exercise_id, exercise_name, set_number, weight_kg, reps, rpe, is_failure, completed, rest_seconds, completed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              set.id,
              s.id,
              set.exerciseId,
              set.exerciseName,
              set.setNumber,
              set.weightKg,
              set.reps,
              set.rpe,
              set.isFailure ? 1 : 0,
              set.completed ? 1 : 0,
              set.restSeconds,
              set.completedAt,
            ]
          );
          setsImported += 1;
        }
        imported += 1;
      }
    });

    return { imported, skippedDuplicates, setsImported };
  }

  async deleteHevyImportedSessions(): Promise<number> {
    const countRow = await this.db.getFirstAsync<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM workout_sessions WHERE id LIKE 'hevy_%'"
    );
    const total = countRow?.cnt ?? 0;
    await this.db.withTransactionAsync(async () => {
      const hevyExRows = await this.db.getAllAsync<{ exercise_id: string }>(
        "SELECT DISTINCT exercise_id FROM workout_sets WHERE session_id LIKE 'hevy_%'"
      );
      await this.db.runAsync("DELETE FROM workout_sets WHERE session_id LIKE 'hevy_%'");
      await this.db.runAsync("DELETE FROM workout_sessions WHERE id LIKE 'hevy_%'");

      // Rimuove anche eventuali esercizi custom orfani creati dall'importazione Hevy precedente
      for (const r of hevyExRows) {
        await this.db.runAsync(
          `DELETE FROM exercises
           WHERE id = ?
             AND is_custom = 1
             AND NOT EXISTS (SELECT 1 FROM workout_sets WHERE exercise_id = ?)
             AND NOT EXISTS (SELECT 1 FROM workout_template_exercises WHERE exercise_id = ?)
             AND NOT EXISTS (SELECT 1 FROM biomechanics_profiles WHERE exercise_id = ?)`,
          [r.exercise_id, r.exercise_id, r.exercise_id, r.exercise_id]
        );
      }
    });
    return total;
  }

  async updateExerciseSessionLog(
    sessionId: string,
    exerciseId: string,
    payload: {
      dateKey: string;
      sessionName: string;
      gymName?: string;
      excludeFrom1RM?: boolean;
      sets: Array<{ id?: string; weightKg: number; reps: number; rpe: number | null; isFailure: boolean }>;
    }
  ): Promise<void> {
    const session = await this.getSessionById(sessionId);
    if (!session) throw new Error('Sessione non trovata.');

    const existingExName =
      session.sets.find((s) => s.exerciseId === exerciseId)?.exerciseName ?? exerciseId;

    // Mantieni l'orario originale ma cambia la data reale (YYYY-MM-DD)
    const oldStart = new Date(session.startedAt);
    const timeMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(payload.dateKey.trim());
    const newStart = timeMatch
      ? new Date(
          Number(timeMatch[1]),
          Number(timeMatch[2]) - 1,
          Number(timeMatch[3]),
          Number.isNaN(oldStart.getTime()) ? 12 : oldStart.getHours(),
          Number.isNaN(oldStart.getTime()) ? 0 : oldStart.getMinutes(),
          0,
          0
        )
      : oldStart;
    const durationSec = Math.max(60, session.durationSec || 2700);
    const newFinish = new Date(newStart.getTime() + durationSec * 1000);

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        'DELETE FROM workout_sets WHERE session_id = ? AND exercise_id = ?',
        [sessionId, exerciseId]
      );

      for (let i = 0; i < payload.sets.length; i++) {
        const s = payload.sets[i];
        await this.db.runAsync(
          `INSERT INTO workout_sets
            (id, session_id, exercise_id, exercise_name, set_number, weight_kg, reps, rpe, is_failure, completed, rest_seconds, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 90, ?)`,
          [
            s.id || createId('set'),
            sessionId,
            exerciseId,
            existingExName,
            i + 1,
            Math.max(0, Math.round(s.weightKg * 100) / 100),
            Math.max(0, Math.round(s.reps)),
            s.rpe,
            s.isFailure ? 1 : 0,
            newStart.toISOString(),
          ]
        );
      }

      const volRow = await this.db.getFirstAsync<{ vol: number }>(
        'SELECT COALESCE(SUM(weight_kg * reps), 0) as vol FROM workout_sets WHERE session_id = ? AND completed = 1',
        [sessionId]
      );

      const nextGymName =
        payload.gymName !== undefined ? payload.gymName.trim() : session.gymName ?? '';
      const nextExclude =
        payload.excludeFrom1RM !== undefined
          ? payload.excludeFrom1RM
            ? 1
            : 0
          : session.excludeFrom1RM
            ? 1
            : 0;

      await this.db.runAsync(
        `UPDATE workout_sessions
         SET name = ?, started_at = ?, finished_at = ?, total_volume_kg = ?, gym_name = ?, exclude_from_1rm = ?
         WHERE id = ?`,
        [
          payload.sessionName.trim() || session.name,
          newStart.toISOString(),
          newFinish.toISOString(),
          Math.round(volRow?.vol ?? 0),
          nextGymName,
          nextExclude,
          sessionId,
        ]
      );
    });
  }

  async deleteExerciseFromSession(sessionId: string, exerciseId: string): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        'DELETE FROM workout_sets WHERE session_id = ? AND exercise_id = ?',
        [sessionId, exerciseId]
      );
      const rem = await this.db.getFirstAsync<{ cnt: number; vol: number }>(
        'SELECT COUNT(*) as cnt, COALESCE(SUM(weight_kg * reps), 0) as vol FROM workout_sets WHERE session_id = ?',
        [sessionId]
      );
      if ((rem?.cnt ?? 0) === 0) {
        await this.db.runAsync('DELETE FROM workout_sessions WHERE id = ?', [sessionId]);
      } else {
        await this.db.runAsync(
          'UPDATE workout_sessions SET total_volume_kg = ? WHERE id = ?',
          [Math.round(rem?.vol ?? 0), sessionId]
        );
      }
    });
  }

  async startSessionFromPastSession(pastSessionId: string): Promise<WorkoutSession> {
    const past = await this.getSessionById(pastSessionId);
    if (!past) throw new Error('Allenamento precedente non trovato.');

    const sessionId = createId('ws');
    const startedAt = new Date().toISOString();
    const profRow = await this.db.getFirstAsync<{ default_gym_name?: string }>(
      "SELECT default_gym_name FROM user_profile WHERE id = 'local_user'"
    );
    const gymName = profRow?.default_gym_name?.trim() ?? '';

    const sourceSets = past.sets.some((s) => s.completed)
      ? past.sets.filter((s) => s.completed)
      : past.sets;

    const order: string[] = [];
    const byEx = new Map<string, WorkoutSet[]>();
    for (const s of sourceSets) {
      if (!byEx.has(s.exerciseId)) {
        order.push(s.exerciseId);
        byEx.set(s.exerciseId, []);
      }
      byEx.get(s.exerciseId)!.push(s);
    }

    const newSets: WorkoutSet[] = [];

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `INSERT INTO workout_sessions
          (id, template_id, name, started_at, finished_at, duration_sec, total_volume_kg, notes, gym_name, exclude_from_1rm)
         VALUES (?, ?, ?, ?, NULL, 0, 0, '', ?, 0)`,
        [sessionId, past.templateId, past.name, startedAt, gymName]
      );

      for (const exId of order) {
        const list = byEx.get(exId) ?? [];
        for (let i = 0; i < list.length; i++) {
          const prev = list[i];
          const setObj: WorkoutSet = {
            id: createId('set'),
            sessionId,
            exerciseId: prev.exerciseId,
            exerciseName: prev.exerciseName,
            setNumber: i + 1,
            weightKg: prev.weightKg,
            reps: prev.reps,
            rpe: null,
            isFailure: false,
            completed: false,
            restSeconds: prev.restSeconds || 90,
            completedAt: null,
          };
          await this.db.runAsync(
            `INSERT INTO workout_sets
              (id, session_id, exercise_id, exercise_name, set_number, weight_kg, reps, rpe, is_failure, completed, rest_seconds, completed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 0, ?, NULL)`,
            [
              setObj.id,
              sessionId,
              setObj.exerciseId,
              setObj.exerciseName,
              setObj.setNumber,
              setObj.weightKg,
              setObj.reps,
              setObj.restSeconds,
            ]
          );
          newSets.push(setObj);
        }
      }
    });

    return {
      id: sessionId,
      templateId: past.templateId,
      name: past.name,
      startedAt,
      finishedAt: null,
      durationSec: 0,
      totalVolumeKg: 0,
      notes: '',
      gymName,
      excludeFrom1RM: false,
      sets: newSets,
    };
  }

  async updateSessionMetadata(
    sessionId: string,
    patch: {
      name?: string;
      dateKey?: string;
      gymName?: string;
      notes?: string;
      excludeFrom1RM?: boolean;
    }
  ): Promise<WorkoutSession> {
    const current = await this.getSessionById(sessionId);
    if (!current) throw new Error('Sessione non trovata.');

    const nextName = patch.name !== undefined ? patch.name.trim() || current.name : current.name;
    const nextGymName =
      patch.gymName !== undefined ? patch.gymName.trim() : current.gymName ?? '';
    const nextNotes = patch.notes !== undefined ? patch.notes.trim() : current.notes;
    const nextExclude =
      patch.excludeFrom1RM !== undefined
        ? patch.excludeFrom1RM
        : Boolean(current.excludeFrom1RM);

    let newStartIso = current.startedAt;
    let newFinishIso = current.finishedAt;

    if (patch.dateKey) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(patch.dateKey.trim());
      if (m) {
        const oldStart = new Date(current.startedAt);
        const newStart = new Date(
          Number(m[1]),
          Number(m[2]) - 1,
          Number(m[3]),
          Number.isNaN(oldStart.getTime()) ? 12 : oldStart.getHours(),
          Number.isNaN(oldStart.getTime()) ? 0 : oldStart.getMinutes(),
          0,
          0
        );
        newStartIso = newStart.toISOString();
        if (current.finishedAt) {
          const durationSec = Math.max(60, current.durationSec || 2700);
          newFinishIso = new Date(newStart.getTime() + durationSec * 1000).toISOString();
        }
      }
    }

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE workout_sessions
         SET name = ?, started_at = ?, finished_at = ?, gym_name = ?, notes = ?, exclude_from_1rm = ?
         WHERE id = ?`,
        [nextName, newStartIso, newFinishIso, nextGymName, nextNotes, nextExclude ? 1 : 0, sessionId]
      );
      if (patch.dateKey && newStartIso !== current.startedAt) {
        await this.db.runAsync(
          'UPDATE workout_sets SET completed_at = ? WHERE session_id = ? AND completed = 1',
          [newStartIso, sessionId]
        );
      }
    });

    const updated = await this.getSessionById(sessionId);
    if (!updated) throw new Error('Impossibile aggiornare la sessione.');
    return updated;
  }

  async getStats(): Promise<WorkoutStats> {
    const rows = await this.db.getAllAsync<{
      finished_at: string;
      total_volume_kg: number;
    }>(
      'SELECT finished_at, total_volume_kg FROM workout_sessions WHERE finished_at IS NOT NULL ORDER BY finished_at DESC'
    );

    const totalSessions = rows.length;
    const now = new Date();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    let sessionsThisWeek = 0;
    let volumeThisWeekKg = 0;
    const uniqueDays = new Set<string>();

    for (const r of rows) {
      const dt = new Date(r.finished_at);
      uniqueDays.add(toLocalDateString(dt));
      if (dt.getTime() >= sevenDaysAgo) {
        sessionsThisWeek += 1;
        volumeThisWeekKg += r.total_volume_kg;
      }
    }

    // Calcolo streak giornaliero consecutivo partendo da oggi o ieri
    let streakDays = 0;
    const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    if (!uniqueDays.has(toLocalDateString(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (uniqueDays.has(toLocalDateString(cursor))) {
      streakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    // Serie ultime 6 settimane
    const weeklySeries: WeeklyVolumePoint[] = [];
    for (let w = 5; w >= 0; w--) {
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - w * 7, 23, 59, 59);
      const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
      let vol = 0;
      let cnt = 0;
      for (const r of rows) {
        const t = new Date(r.finished_at).getTime();
        if (t > start.getTime() && t <= end.getTime()) {
          vol += r.total_volume_kg;
          cnt += 1;
        }
      }
      weeklySeries.push({
        weekLabel: `S-${w === 0 ? 'att' : w}`,
        volumeKg: Math.round(vol),
        sessionsCount: cnt,
      });
    }

    return {
      streakDays,
      sessionsThisWeek,
      totalSessions,
      volumeThisWeekKg: Math.round(volumeThisWeekKg),
      weeklySeries,
    };
  }

  private async attachSets(row: SessionRow): Promise<WorkoutSession> {
    const setRows = await this.db.getAllAsync<SetRow>(
      'SELECT * FROM workout_sets WHERE session_id = ? ORDER BY rowid ASC',
      [row.id]
    );
    return {
      id: row.id,
      templateId: row.template_id,
      name: row.name,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      durationSec: row.duration_sec,
      totalVolumeKg: row.total_volume_kg,
      notes: row.notes,
      gymName: row.gym_name ?? '',
      excludeFrom1RM: row.exclude_from_1rm === 1,
      sets: setRows.map(mapSet),
    };
  }
}
