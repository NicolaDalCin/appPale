import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  DailyNutritionSummary,
  MealType,
  NutritionEntry,
  NutritionGoals,
} from '../../../types/models';
import { createId } from '../../../utils/id';
import type { NutritionRepository } from '../types';

interface NutritionRow {
  id: string;
  log_date: string;
  meal_type: MealType;
  name: string;
  portion_grams: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  source: 'manual' | 'ai_scan';
  confidence: number | null;
  image_uri: string | null;
  created_at: string;
}

function mapEntry(row: NutritionRow): NutritionEntry {
  return {
    id: row.id,
    logDate: row.log_date,
    mealType: row.meal_type,
    name: row.name,
    portionGrams: row.portion_grams,
    calories: row.calories,
    proteinG: row.protein_g,
    carbsG: row.carbs_g,
    fatG: row.fat_g,
    source: row.source,
    confidence: row.confidence,
    imageUri: row.image_uri,
    createdAt: row.created_at,
  };
}

export class SqliteNutritionRepository implements NutritionRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async getDailySummary(logDate: string): Promise<DailyNutritionSummary> {
    const rows = await this.db.getAllAsync<NutritionRow>(
      'SELECT * FROM nutrition_logs WHERE log_date = ? ORDER BY created_at ASC',
      [logDate]
    );
    const entries = rows.map(mapEntry);
    return {
      logDate,
      calories: Math.round(entries.reduce((acc, e) => acc + e.calories, 0)),
      proteinG: Math.round(entries.reduce((acc, e) => acc + e.proteinG, 0) * 10) / 10,
      carbsG: Math.round(entries.reduce((acc, e) => acc + e.carbsG, 0) * 10) / 10,
      fatG: Math.round(entries.reduce((acc, e) => acc + e.fatG, 0) * 10) / 10,
      entries,
    };
  }

  async addEntry(entry: Omit<NutritionEntry, 'id' | 'createdAt'>): Promise<NutritionEntry> {
    const id = createId('meal');
    const createdAt = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO nutrition_logs
        (id, log_date, meal_type, name, portion_grams, calories, protein_g, carbs_g, fat_g, source, confidence, image_uri, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        entry.logDate,
        entry.mealType,
        entry.name.trim(),
        Math.round(entry.portionGrams),
        Math.round(entry.calories),
        Math.round(entry.proteinG * 10) / 10,
        Math.round(entry.carbsG * 10) / 10,
        Math.round(entry.fatG * 10) / 10,
        entry.source,
        entry.confidence ?? null,
        entry.imageUri ?? null,
        createdAt,
      ]
    );
    return { ...entry, id, createdAt };
  }

  async updateEntry(entry: NutritionEntry): Promise<NutritionEntry> {
    await this.db.runAsync(
      `UPDATE nutrition_logs
       SET meal_type = ?, name = ?, portion_grams = ?, calories = ?, protein_g = ?, carbs_g = ?, fat_g = ?
       WHERE id = ?`,
      [
        entry.mealType,
        entry.name.trim(),
        Math.round(entry.portionGrams),
        Math.round(entry.calories),
        Math.round(entry.proteinG * 10) / 10,
        Math.round(entry.carbsG * 10) / 10,
        Math.round(entry.fatG * 10) / 10,
        entry.id,
      ]
    );
    return entry;
  }

  async deleteEntry(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM nutrition_logs WHERE id = ?', [id]);
  }

  async getGoals(): Promise<NutritionGoals> {
    const row = await this.db.getFirstAsync<{
      goal_calories: number;
      goal_protein_g: number;
      goal_carbs_g: number;
      goal_fat_g: number;
    }>('SELECT goal_calories, goal_protein_g, goal_carbs_g, goal_fat_g FROM user_profile WHERE id = ?', [
      'local_user',
    ]);
    return {
      calories: row?.goal_calories ?? 2400,
      proteinG: row?.goal_protein_g ?? 165,
      carbsG: row?.goal_carbs_g ?? 260,
      fatG: row?.goal_fat_g ?? 75,
    };
  }

  async updateGoals(goals: NutritionGoals): Promise<NutritionGoals> {
    await this.db.runAsync(
      `UPDATE user_profile
       SET goal_calories = ?, goal_protein_g = ?, goal_carbs_g = ?, goal_fat_g = ?
       WHERE id = 'local_user'`,
      [
        Math.round(goals.calories),
        Math.round(goals.proteinG),
        Math.round(goals.carbsG),
        Math.round(goals.fatG),
      ]
    );
    return goals;
  }
}
