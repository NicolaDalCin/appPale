import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  DailyNutritionSummary,
  MealType,
  NutritionEntry,
  NutritionGoals,
  SavedFood,
  SavedMeal,
  SavedMealItem,
} from '../../../types/models';
import { createId } from '../../../utils/id';
import { computePer100g, normalizeFoodKey } from '../../../utils/nutritionHelpers';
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

interface SavedFoodRow {
  id: string;
  name: string;
  normalized_name: string;
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  last_portion_grams: number;
  use_count: number;
  last_used_at: string;
}

interface SavedMealRow {
  id: string;
  name: string;
  default_meal_type: MealType;
  items_json: string;
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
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

function mapSavedFood(row: SavedFoodRow): SavedFood {
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    kcalPer100g: row.kcal_per_100g,
    proteinPer100g: row.protein_per_100g,
    carbsPer100g: row.carbs_per_100g,
    fatPer100g: row.fat_per_100g,
    lastPortionGrams: row.last_portion_grams,
    useCount: row.use_count,
    lastUsedAt: row.last_used_at,
  };
}

function mapSavedMeal(row: SavedMealRow): SavedMeal {
  let items: SavedMealItem[] = [];
  try {
    const parsed = JSON.parse(row.items_json);
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }
  return {
    id: row.id,
    name: row.name,
    defaultMealType: row.default_meal_type,
    items,
    totalCalories: row.total_calories,
    totalProteinG: row.total_protein_g,
    totalCarbsG: row.total_carbs_g,
    totalFatG: row.total_fat_g,
    createdAt: row.created_at,
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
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
      proteinG: round1(entries.reduce((acc, e) => acc + e.proteinG, 0)),
      carbsG: round1(entries.reduce((acc, e) => acc + e.carbsG, 0)),
      fatG: round1(entries.reduce((acc, e) => acc + e.fatG, 0)),
      entries,
    };
  }

  async addEntry(entry: Omit<NutritionEntry, 'id' | 'createdAt'>): Promise<NutritionEntry> {
    const id = createId('meal');
    const createdAt = new Date().toISOString();
    const cleanName = entry.name.trim();
    const safeGrams = Math.max(1, Math.round(entry.portionGrams));
    const safeKcal = Math.round(entry.calories);
    const safeP = round1(entry.proteinG);
    const safeC = round1(entry.carbsG);
    const safeF = round1(entry.fatG);

    await this.db.runAsync(
      `INSERT INTO nutrition_logs
        (id, log_date, meal_type, name, portion_grams, calories, protein_g, carbs_g, fat_g, source, confidence, image_uri, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        entry.logDate,
        entry.mealType,
        cleanName,
        safeGrams,
        safeKcal,
        safeP,
        safeC,
        safeF,
        entry.source,
        entry.confidence ?? null,
        entry.imageUri ?? null,
        createdAt,
      ]
    );

    if (cleanName) {
      await this.upsertSavedFoodFromEntry({
        name: cleanName,
        portionGrams: safeGrams,
        calories: safeKcal,
        proteinG: safeP,
        carbsG: safeC,
        fatG: safeF,
      });
    }

    return {
      ...entry,
      name: cleanName,
      portionGrams: safeGrams,
      calories: safeKcal,
      proteinG: safeP,
      carbsG: safeC,
      fatG: safeF,
      id,
      createdAt,
    };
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
        round1(entry.proteinG),
        round1(entry.carbsG),
        round1(entry.fatG),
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

  async listSavedFoods(query = '', limit = 60): Promise<SavedFood[]> {
    const cleanQ = normalizeFoodKey(query);
    if (cleanQ) {
      const rows = await this.db.getAllAsync<SavedFoodRow>(
        `SELECT * FROM saved_foods
         WHERE normalized_name LIKE ?
         ORDER BY use_count DESC, last_used_at DESC
         LIMIT ?`,
        [`%${cleanQ}%`, limit]
      );
      return rows.map(mapSavedFood);
    }
    const rows = await this.db.getAllAsync<SavedFoodRow>(
      `SELECT * FROM saved_foods
       ORDER BY last_used_at DESC, use_count DESC
       LIMIT ?`,
      [limit]
    );
    return rows.map(mapSavedFood);
  }

  async upsertSavedFoodFromEntry(entry: {
    name: string;
    portionGrams: number;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  }): Promise<SavedFood> {
    const cleanName = entry.name.trim();
    const norm = normalizeFoodKey(cleanName);
    const per100 = computePer100g(
      entry.portionGrams,
      entry.calories,
      entry.proteinG,
      entry.carbsG,
      entry.fatG
    );
    const now = new Date().toISOString();
    const safePortion = Math.max(1, Math.round(entry.portionGrams || 100));
    const newId = createId('sfood');

    await this.db.runAsync(
      `INSERT INTO saved_foods
        (id, name, normalized_name, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, last_portion_grams, use_count, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(normalized_name) DO UPDATE SET
         name = excluded.name,
         kcal_per_100g = excluded.kcal_per_100g,
         protein_per_100g = excluded.protein_per_100g,
         carbs_per_100g = excluded.carbs_per_100g,
         fat_per_100g = excluded.fat_per_100g,
         last_portion_grams = excluded.last_portion_grams,
         use_count = saved_foods.use_count + 1,
         last_used_at = excluded.last_used_at`,
      [
        newId,
        cleanName,
        norm,
        per100.kcalPer100g,
        per100.proteinPer100g,
        per100.carbsPer100g,
        per100.fatPer100g,
        safePortion,
        now,
      ]
    );

    const row = await this.db.getFirstAsync<SavedFoodRow>(
      'SELECT * FROM saved_foods WHERE normalized_name = ?',
      [norm]
    );
    if (!row) {
      throw new Error('Impossibile salvare alimento nella libreria personale.');
    }
    return mapSavedFood(row);
  }

  async deleteSavedFood(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM saved_foods WHERE id = ?', [id]);
  }

  async listSavedMeals(): Promise<SavedMeal[]> {
    const rows = await this.db.getAllAsync<SavedMealRow>(
      'SELECT * FROM saved_meals ORDER BY created_at DESC'
    );
    return rows.map(mapSavedMeal);
  }

  async saveMealTemplate(input: {
    name: string;
    defaultMealType: MealType;
    items: SavedMealItem[];
  }): Promise<SavedMeal> {
    const id = createId('smeal');
    const createdAt = new Date().toISOString();
    const cleanName = input.name.trim() || 'Pasto salvato';
    const totalCalories = Math.round(input.items.reduce((acc, i) => acc + i.calories, 0));
    const totalProteinG = round1(input.items.reduce((acc, i) => acc + i.proteinG, 0));
    const totalCarbsG = round1(input.items.reduce((acc, i) => acc + i.carbsG, 0));
    const totalFatG = round1(input.items.reduce((acc, i) => acc + i.fatG, 0));

    await this.db.runAsync(
      `INSERT INTO saved_meals
        (id, name, default_meal_type, items_json, total_calories, total_protein_g, total_carbs_g, total_fat_g, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        cleanName,
        input.defaultMealType,
        JSON.stringify(input.items),
        totalCalories,
        totalProteinG,
        totalCarbsG,
        totalFatG,
        createdAt,
      ]
    );

    return {
      id,
      name: cleanName,
      defaultMealType: input.defaultMealType,
      items: input.items,
      totalCalories,
      totalProteinG,
      totalCarbsG,
      totalFatG,
      createdAt,
    };
  }

  async deleteSavedMeal(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM saved_meals WHERE id = ?', [id]);
  }

  async applySavedMeal(
    mealId: string,
    logDate: string,
    targetMealType: MealType
  ): Promise<number> {
    const row = await this.db.getFirstAsync<SavedMealRow>(
      'SELECT * FROM saved_meals WHERE id = ?',
      [mealId]
    );
    if (!row) return 0;
    const meal = mapSavedMeal(row);
    for (const item of meal.items) {
      await this.addEntry({
        logDate,
        mealType: targetMealType,
        name: item.name,
        portionGrams: item.portionGrams,
        calories: item.calories,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        source: 'manual',
      });
    }
    return meal.items.length;
  }

  async copyMealFromDate(
    fromDate: string,
    toDate: string,
    mealType: MealType
  ): Promise<number> {
    const rows = await this.db.getAllAsync<NutritionRow>(
      'SELECT * FROM nutrition_logs WHERE log_date = ? AND meal_type = ? ORDER BY created_at ASC',
      [fromDate, mealType]
    );
    if (rows.length === 0) return 0;
    for (const row of rows) {
      await this.addEntry({
        logDate: toDate,
        mealType,
        name: row.name,
        portionGrams: row.portion_grams,
        calories: row.calories,
        proteinG: row.protein_g,
        carbsG: row.carbs_g,
        fatG: row.fat_g,
        source: row.source,
      });
    }
    return rows.length;
  }

  async listRecentDailyTotals(
    days = 14
  ): Promise<Array<{ logDate: string; calories: number; proteinG: number; carbsG: number; fatG: number }>> {
    const rows = await this.db.getAllAsync<{
      log_date: string;
      cal: number;
      prot: number;
      carb: number;
      fat: number;
    }>(
      `SELECT log_date,
              COALESCE(SUM(calories), 0) as cal,
              COALESCE(SUM(protein_g), 0) as prot,
              COALESCE(SUM(carbs_g), 0) as carb,
              COALESCE(SUM(fat_g), 0) as fat
       FROM nutrition_logs
       GROUP BY log_date
       ORDER BY log_date DESC
       LIMIT ?`,
      [days]
    );
    return rows.map((r) => ({
      logDate: r.log_date,
      calories: Math.round(r.cal),
      proteinG: round1(r.prot),
      carbsG: round1(r.carb),
      fatG: round1(r.fat),
    }));
  }
}
