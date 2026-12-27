import type { SQLiteDatabase } from 'expo-sqlite';
import type { BiomechanicsProfile, ResistanceType } from '../../../types/models';
import type { MovementPattern } from '../../../utils/movementPattern';
import { createId } from '../../../utils/id';
import type { BiomechanicsRepository } from '../types';

interface BiomechanicsRow {
  id: string;
  name: string;
  exercise_id: string | null;
  exercise_name: string;
  gym_label: string;
  movement_pattern: string | null;
  resistance_type: ResistanceType;
  load_arm_m: number;
  effort_arm_m: number;
  start_angle_deg: number;
  end_angle_deg: number;
  load_offset_deg: number;
  arm_tare_kg: number;
  pulley_ratio: number;
  cam_curve_factor: number;
  concentric_time_sec: number;
  default_reps: number;
  notes: string;
  image_uri: string | null;
  created_at: string;
}

function mapRow(row: BiomechanicsRow): BiomechanicsProfile {
  return {
    id: row.id,
    name: row.name,
    exerciseId: row.exercise_id,
    exerciseName: row.exercise_name,
    gymLabel: row.gym_label,
    movementPattern: (row.movement_pattern as MovementPattern) ?? undefined,
    resistanceType: row.resistance_type,
    loadArmM: row.load_arm_m,
    effortArmM: row.effort_arm_m,
    startAngleDeg: row.start_angle_deg,
    endAngleDeg: row.end_angle_deg,
    loadOffsetDeg: row.load_offset_deg,
    armTareKg: row.arm_tare_kg,
    pulleyRatio: row.pulley_ratio === 2 ? 2 : 1,
    camCurveFactor: row.cam_curve_factor,
    concentricTimeSec: row.concentric_time_sec,
    defaultReps: row.default_reps,
    notes: row.notes,
    imageUri: row.image_uri,
    createdAt: row.created_at,
  };
}

export class SqliteBiomechanicsRepository implements BiomechanicsRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async listProfiles(): Promise<BiomechanicsProfile[]> {
    const rows = await this.db.getAllAsync<BiomechanicsRow>(
      'SELECT * FROM biomechanics_profiles ORDER BY created_at DESC'
    );
    return rows.map(mapRow);
  }

  async getProfileById(id: string): Promise<BiomechanicsProfile | null> {
    const row = await this.db.getFirstAsync<BiomechanicsRow>(
      'SELECT * FROM biomechanics_profiles WHERE id = ?',
      [id]
    );
    return row ? mapRow(row) : null;
  }

  async findByExerciseId(exerciseId: string): Promise<BiomechanicsProfile | null> {
    const row = await this.db.getFirstAsync<BiomechanicsRow>(
      'SELECT * FROM biomechanics_profiles WHERE exercise_id = ? ORDER BY created_at DESC LIMIT 1',
      [exerciseId]
    );
    return row ? mapRow(row) : null;
  }

  async saveProfile(
    input: Omit<BiomechanicsProfile, 'id' | 'createdAt'> & { id?: string }
  ): Promise<BiomechanicsProfile> {
    const id = input.id ?? createId('bio');
    const existing = await this.getProfileById(id);
    const createdAt = existing?.createdAt ?? new Date().toISOString();

    await this.db.runAsync(
      `INSERT OR REPLACE INTO biomechanics_profiles
        (id, name, exercise_id, exercise_name, gym_label, movement_pattern, resistance_type, load_arm_m, effort_arm_m,
         start_angle_deg, end_angle_deg, load_offset_deg, arm_tare_kg, pulley_ratio,
         cam_curve_factor, concentric_time_sec, default_reps, notes, image_uri, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        input.exerciseId ?? null,
        input.exerciseName.trim(),
        input.gymLabel.trim(),
        input.movementPattern ?? null,
        input.resistanceType,
        input.loadArmM,
        input.effortArmM,
        input.startAngleDeg,
        input.endAngleDeg,
        input.loadOffsetDeg,
        input.armTareKg,
        input.pulleyRatio,
        input.camCurveFactor,
        input.concentricTimeSec,
        input.defaultReps,
        input.notes.trim(),
        input.imageUri ?? null,
        createdAt,
      ]
    );

    return {
      ...input,
      id,
      createdAt,
    };
  }

  async deleteProfile(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM biomechanics_profiles WHERE id = ?', [id]);
  }
}
