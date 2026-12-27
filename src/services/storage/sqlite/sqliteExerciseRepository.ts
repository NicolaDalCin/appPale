import type { SQLiteDatabase } from 'expo-sqlite';
import type { Exercise, ExerciseFilter } from '../../../types/models';
import { createId } from '../../../utils/id';
import type { ExerciseRepository } from '../types';

interface ExerciseRow {
  id: string;
  name: string;
  force: string | null;
  level: string;
  mechanic: string | null;
  equipment: string | null;
  primary_muscles: string;
  secondary_muscles: string;
  instructions: string;
  category: string;
  images: string;
  is_custom: number;
}

function mapRow(row: ExerciseRow): Exercise {
  return {
    id: row.id,
    name: row.name,
    force: row.force,
    level: row.level,
    mechanic: row.mechanic,
    equipment: row.equipment,
    primaryMuscles: safeParseArray(row.primary_muscles),
    secondaryMuscles: safeParseArray(row.secondary_muscles),
    instructions: safeParseArray(row.instructions),
    category: row.category,
    images: safeParseArray(row.images),
    isCustom: row.is_custom === 1,
  };
}

function safeParseArray(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export class SqliteExerciseRepository implements ExerciseRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async count(): Promise<number> {
    const row = await this.db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM exercises');
    return row?.cnt ?? 0;
  }

  async search(filter?: ExerciseFilter): Promise<Exercise[]> {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filter?.query && filter.query.trim().length > 0) {
      const q = `%${filter.query.trim().toLowerCase()}%`;
      clauses.push('(LOWER(name) LIKE ? OR LOWER(primary_muscles) LIKE ? OR LOWER(equipment) LIKE ?)');
      params.push(q, q, q);
    }

    if (filter?.muscles && filter.muscles.length > 0) {
      const placeholders = filter.muscles.map(() => '?').join(', ');
      clauses.push(`LOWER(primary_muscle) IN (${placeholders})`);
      params.push(...filter.muscles.map((m) => m.toLowerCase()));
    } else if (filter?.muscle && filter.muscle !== 'all') {
      clauses.push('LOWER(primary_muscle) = ?');
      params.push(filter.muscle.toLowerCase());
    }

    if (filter?.equipment && filter.equipment !== 'all') {
      clauses.push('LOWER(COALESCE(equipment, \'body only\')) = ?');
      params.push(filter.equipment.toLowerCase());
    }

    if (filter?.level && filter.level !== 'all') {
      clauses.push('LOWER(level) = ?');
      params.push(filter.level.toLowerCase());
    }

    if (filter?.onlyCustom) {
      clauses.push('is_custom = 1');
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = filter?.limit ?? 80;
    const offset = filter?.offset ?? 0;

    const rows = await this.db.getAllAsync<ExerciseRow>(
      `SELECT * FROM exercises ${where} ORDER BY is_custom DESC, name ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    return rows.map(mapRow);
  }

  async getById(id: string): Promise<Exercise | null> {
    const row = await this.db.getFirstAsync<ExerciseRow>('SELECT * FROM exercises WHERE id = ?', [id]);
    return row ? mapRow(row) : null;
  }

  async getFilterOptions(): Promise<{ muscles: string[]; equipment: string[] }> {
    const muscleRows = await this.db.getAllAsync<{ primary_muscle: string }>(
      "SELECT DISTINCT primary_muscle FROM exercises WHERE primary_muscle IS NOT NULL AND primary_muscle != '' ORDER BY primary_muscle ASC"
    );
    const equipRows = await this.db.getAllAsync<{ eq: string }>(
      "SELECT DISTINCT COALESCE(equipment, 'body only') as eq FROM exercises ORDER BY eq ASC"
    );
    return {
      muscles: muscleRows.map((r) => r.primary_muscle),
      equipment: equipRows.map((r) => r.eq),
    };
  }

  async createCustom(input: Omit<Exercise, 'id' | 'isCustom'>): Promise<Exercise> {
    const id = createId('ex_custom');
    const primaryMuscle = input.primaryMuscles[0] ?? 'other';
    await this.db.runAsync(
      `INSERT INTO exercises
        (id, name, force, level, mechanic, equipment, primary_muscle, primary_muscles, secondary_muscles, instructions, category, images, is_custom)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        id,
        input.name.trim(),
        input.force,
        input.level,
        input.mechanic,
        input.equipment,
        primaryMuscle,
        JSON.stringify(input.primaryMuscles),
        JSON.stringify(input.secondaryMuscles),
        JSON.stringify(input.instructions),
        input.category,
        JSON.stringify(input.images),
      ]
    );
    return {
      ...input,
      id,
      isCustom: true,
    };
  }

  async deleteCustom(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM exercises WHERE id = ? AND is_custom = 1', [id]);
  }
}
