import * as SQLite from 'expo-sqlite';
import { generateFriendCode } from '../../../utils/id';
import { computePer100g, normalizeFoodKey } from '../../../utils/nutritionHelpers';
import { inferMuscleAndEquipmentFromName } from '../../../utils/muscles';
import { classifyMovementPattern } from '../../../utils/movementPattern';
import { CUSTOM_SEED_EXERCISES } from '../../../data/customSeedExercises';
import {
  DEFAULT_BIOMECHANICS_PROFILES,
  DEFAULT_DEMO_FEED,
  DEFAULT_DEMO_FRIENDS,
  DEFAULT_TEMPLATES,
  SEED_VERSION,
} from './seedData';

interface RawExerciseJson {
  id: string;
  name: string;
  force?: string | null;
  level?: string;
  mechanic?: string | null;
  equipment?: string | null;
  primaryMuscles?: string[];
  secondaryMuscles?: string[];
  instructions?: string[];
  category?: string;
  images?: string[];
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = initDatabase();
  }
  return dbPromise;
}

async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('irontrack.db');
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  await createSchema(db);
  await runMigrations(db);
  await runSeedIfNeeded(db);
  return db;
}

async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  // Migrazioni sicure per installazioni esistenti
  try {
    await db.execAsync('ALTER TABLE biomechanics_profiles ADD COLUMN movement_pattern TEXT;');
  } catch {
    // Colonna già presente
  }
  try {
    await db.execAsync('ALTER TABLE exercises ADD COLUMN movement_pattern TEXT;');
  } catch {
    // Colonna già presente
  }
  try {
    await db.execAsync("ALTER TABLE user_profile ADD COLUMN default_gym_name TEXT NOT NULL DEFAULT '';");
  } catch {
    // Colonna già presente
  }
  try {
    await db.execAsync("ALTER TABLE workout_sessions ADD COLUMN gym_name TEXT NOT NULL DEFAULT '';");
  } catch {
    // Colonna già presente
  }
  try {
    await db.execAsync('ALTER TABLE workout_sessions ADD COLUMN exclude_from_1rm INTEGER NOT NULL DEFAULT 0;');
  } catch {
    // Colonna già presente
  }
  try {
    await db.execAsync("ALTER TABLE user_profile ADD COLUMN fitness_goal TEXT NOT NULL DEFAULT 'hypertrophy';");
  } catch {
    // Colonna già presente
  }
  try {
    await db.execAsync("ALTER TABLE user_profile ADD COLUMN sex TEXT NOT NULL DEFAULT 'male';");
  } catch {
    // Colonna già presente
  }
  try {
    await db.execAsync('ALTER TABLE user_profile ADD COLUMN height_cm REAL;');
  } catch {
    // Colonna già presente
  }

  // Fix esplicito esercizi errati come "Rematore T Bar con Petto Appoggiato" finiti in Petto
  const misclassifiedRows = await db.getAllAsync<{ id: string; name: string }>(
    "SELECT id, name FROM exercises WHERE LOWER(primary_muscle) = 'chest'"
  );
  for (const row of misclassifiedRows) {
    if (/rematore|t[\s-]?bar|chest[\s-]?supported.*row|row.*petto\s+appoggiato/i.test(row.name)) {
      await db.runAsync(
        `UPDATE exercises
         SET primary_muscle = 'lats',
             primary_muscles = '["lats"]',
             movement_pattern = 'horizontal_pull'
         WHERE id = ?`,
        [row.id]
      );
    }
  }

  // Inserimento idempotente esercizi moderni mancanti da free-exercise-db
  for (const ex of CUSTOM_SEED_EXERCISES) {
    const primaryMuscle = ex.primaryMuscles[0] ?? 'middle back';
    await db.runAsync(
      `INSERT OR IGNORE INTO exercises
        (id, name, force, level, mechanic, equipment, primary_muscle, primary_muscles, secondary_muscles, instructions, category, images, is_custom, movement_pattern)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        ex.id,
        ex.name,
        ex.force,
        ex.level,
        ex.mechanic,
        ex.equipment,
        primaryMuscle,
        JSON.stringify(ex.primaryMuscles),
        JSON.stringify(ex.secondaryMuscles),
        JSON.stringify(ex.instructions),
        ex.category,
        JSON.stringify(ex.images),
        ex.movementPattern ?? null,
      ]
    );
  }

  // Riclassificazione automatica degli esercizi personali già presenti con 'other' o mismatch noti (es. Alzate Laterali -> shoulders)
  const customRows = await db.getAllAsync<{
    id: string;
    name: string;
    primary_muscle: string;
    equipment: string | null;
  }>('SELECT id, name, primary_muscle, equipment FROM exercises WHERE is_custom = 1');

  for (const row of customRows) {
    const inferred = inferMuscleAndEquipmentFromName(row.name);
    const current = (row.primary_muscle ?? '').toLowerCase();
    const isBroken =
      !current ||
      current === 'other' ||
      (current === 'lats' && /laterali|lateral raise|alzate|shoulder|spalle/i.test(row.name));
    if (isBroken) {
      const pattern = classifyMovementPattern({
        name: row.name,
        primaryMuscles: [inferred.muscle],
        mechanic: null,
        force: null,
      });
      await db.runAsync(
        `UPDATE exercises
         SET primary_muscle = ?, primary_muscles = ?, secondary_muscles = ?,
             equipment = COALESCE(NULLIF(equipment, 'other'), ?), movement_pattern = ?
         WHERE id = ?`,
        [
          inferred.muscle,
          JSON.stringify([inferred.muscle]),
          JSON.stringify(inferred.secondary),
          inferred.equipment,
          pattern,
          row.id,
        ]
      );
    }
  }

  // Nessun esercizio visibile deve avere 'other' come muscolo primario
  const otherRows = await db.getAllAsync<{ id: string; name: string }>(
    "SELECT id, name FROM exercises WHERE LOWER(primary_muscle) = 'other' OR primary_muscle = ''"
  );
  for (const row of otherRows) {
    const inferred = inferMuscleAndEquipmentFromName(row.name);
    await db.runAsync(
      'UPDATE exercises SET primary_muscle = ?, primary_muscles = ? WHERE id = ?',
      [inferred.muscle, JSON.stringify([inferred.muscle]), row.id]
    );
  }

  // Aggiorna movement_pattern e inserisce eventuali nuovi preset biomeccanici comparabili
  for (const p of DEFAULT_BIOMECHANICS_PROFILES) {
    await db.runAsync(
      `INSERT OR IGNORE INTO biomechanics_profiles
        (id, name, exercise_id, exercise_name, gym_label, movement_pattern, resistance_type, load_arm_m, effort_arm_m,
         start_angle_deg, end_angle_deg, load_offset_deg, arm_tare_kg, pulley_ratio,
         cam_curve_factor, concentric_time_sec, default_reps, notes, image_uri, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      [
        p.id,
        p.name,
        p.exerciseId,
        p.exerciseName,
        p.gymLabel,
        p.movementPattern ?? null,
        p.resistanceType,
        p.loadArmM,
        p.effortArmM,
        p.startAngleDeg,
        p.endAngleDeg,
        p.loadOffsetDeg,
        p.armTareKg,
        p.pulleyRatio,
        p.camCurveFactor,
        p.concentricTimeSec,
        p.defaultReps,
        p.notes,
        p.createdAt,
      ]
    );
    await db.runAsync(
      `UPDATE biomechanics_profiles
       SET movement_pattern = COALESCE(?, movement_pattern),
           resistance_type = ?,
           load_arm_m = ?,
           effort_arm_m = ?,
           start_angle_deg = ?,
           end_angle_deg = ?,
           load_offset_deg = ?,
           arm_tare_kg = ?,
           pulley_ratio = ?,
           cam_curve_factor = ?
       WHERE id = ?`,
      [
        p.movementPattern ?? null,
        p.resistanceType,
        p.loadArmM,
        p.effortArmM,
        p.startAngleDeg,
        p.endAngleDeg,
        p.loadOffsetDeg,
        p.armTareKg,
        p.pulleyRatio,
        p.camCurveFactor,
        p.id,
      ]
    );
  }

  // Backfill libreria personale `saved_foods` dai log esistenti (solo se vuota)
  const savedFoodCount = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM saved_foods'
  );
  if ((savedFoodCount?.cnt ?? 0) === 0) {
    const oldLogs = await db.getAllAsync<{
      name: string;
      portion_grams: number;
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      created_at: string;
    }>('SELECT name, portion_grams, calories, protein_g, carbs_g, fat_g, created_at FROM nutrition_logs ORDER BY created_at ASC');
    for (const row of oldLogs) {
      const cleanName = row.name?.trim();
      if (!cleanName) continue;
      const norm = normalizeFoodKey(cleanName);
      if (!norm) continue;
      const per100 = computePer100g(
        row.portion_grams || 100,
        row.calories || 0,
        row.protein_g || 0,
        row.carbs_g || 0,
        row.fat_g || 0
      );
      await db.runAsync(
        `INSERT INTO saved_foods
          (id, name, normalized_name, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, last_portion_grams, use_count, last_used_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(normalized_name) DO UPDATE SET
           kcal_per_100g = excluded.kcal_per_100g,
           protein_per_100g = excluded.protein_per_100g,
           carbs_per_100g = excluded.carbs_per_100g,
           fat_per_100g = excluded.fat_per_100g,
           last_portion_grams = excluded.last_portion_grams,
           use_count = saved_foods.use_count + 1,
           last_used_at = excluded.last_used_at`,
        [
          `sfood_${norm.replace(/[^a-z0-9]/g, '_').slice(0, 40)}`,
          cleanName,
          norm,
          per100.kcalPer100g,
          per100.proteinPer100g,
          per100.carbsPer100g,
          per100.fatPer100g,
          Math.max(1, Math.round(row.portion_grams || 100)),
          row.created_at || new Date().toISOString(),
        ]
      );
    }
  }
  // Backfill `body_measurements` unificata dalla tabella legacy `body_metrics` (solo se vuota)
  const bmCount = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM body_measurements'
  );
  if ((bmCount?.cnt ?? 0) === 0) {
    const legacyRows = await db.getAllAsync<{
      id: string;
      recorded_at: string;
      weight_kg: number | null;
      waist_cm: number | null;
      chest_cm: number | null;
      arm_cm: number | null;
      thigh_cm: number | null;
      hips_cm: number | null;
      shoulders_cm: number | null;
      note: string;
    }>('SELECT * FROM body_metrics ORDER BY recorded_at ASC');
    for (const r of legacyRows) {
      await db.runAsync(
        `INSERT OR IGNORE INTO body_measurements
          (id, recorded_at, weight_kg, waist_cm, neck_cm, hips_cm, chest_cm, shoulders_cm, arm_cm, thigh_cm, calf_cm, note)
         VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, NULL, ?)`,
        [
          r.id,
          r.recorded_at,
          r.weight_kg,
          r.waist_cm,
          r.hips_cm,
          r.chest_cm,
          r.shoulders_cm,
          r.arm_cm,
          r.thigh_cm,
          r.note ?? '',
        ]
      );
    }
  }
}

async function createSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_profile (
      id TEXT PRIMARY KEY NOT NULL,
      display_name TEXT NOT NULL,
      username TEXT NOT NULL,
      friend_code TEXT NOT NULL,
      default_gym_name TEXT NOT NULL DEFAULT '',
      fitness_goal TEXT NOT NULL DEFAULT 'hypertrophy',
      sex TEXT NOT NULL DEFAULT 'male',
      height_cm REAL,
      goal_calories INTEGER NOT NULL DEFAULT 2400,
      goal_protein_g INTEGER NOT NULL DEFAULT 165,
      goal_carbs_g INTEGER NOT NULL DEFAULT 260,
      goal_fat_g INTEGER NOT NULL DEFAULT 75,
      share_workouts INTEGER NOT NULL DEFAULT 0,
      share_nutrition INTEGER NOT NULL DEFAULT 0,
      share_progress_photos INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      force TEXT,
      level TEXT NOT NULL,
      mechanic TEXT,
      equipment TEXT,
      primary_muscle TEXT NOT NULL,
      primary_muscles TEXT NOT NULL,
      secondary_muscles TEXT NOT NULL,
      instructions TEXT NOT NULL,
      category TEXT NOT NULL,
      images TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0,
      movement_pattern TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_exercises_name ON exercises(name);
    CREATE INDEX IF NOT EXISTS idx_exercises_primary_muscle ON exercises(primary_muscle);
    CREATE INDEX IF NOT EXISTS idx_exercises_equipment ON exercises(equipment);

    CREATE TABLE IF NOT EXISTS workout_templates (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      estimated_minutes INTEGER NOT NULL DEFAULT 60,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workout_template_exercises (
      id TEXT PRIMARY KEY NOT NULL,
      template_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      exercise_name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      target_sets INTEGER NOT NULL DEFAULT 3,
      target_reps TEXT NOT NULL DEFAULT '8-12',
      rest_seconds INTEGER NOT NULL DEFAULT 90,
      biomechanics_profile_id TEXT,
      FOREIGN KEY (template_id) REFERENCES workout_templates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workout_sessions (
      id TEXT PRIMARY KEY NOT NULL,
      template_id TEXT,
      name TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      total_volume_kg INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      gym_name TEXT NOT NULL DEFAULT '',
      exclude_from_1rm INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_finished ON workout_sessions(finished_at);

    CREATE TABLE IF NOT EXISTS workout_sets (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      exercise_name TEXT NOT NULL,
      set_number INTEGER NOT NULL,
      weight_kg REAL NOT NULL DEFAULT 0,
      reps INTEGER NOT NULL DEFAULT 0,
      rpe REAL,
      is_failure INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      rest_seconds INTEGER NOT NULL DEFAULT 90,
      completed_at TEXT,
      FOREIGN KEY (session_id) REFERENCES workout_sessions(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_sets_exercise ON workout_sets(exercise_id);
    CREATE INDEX IF NOT EXISTS idx_sets_session ON workout_sets(session_id);

    CREATE TABLE IF NOT EXISTS nutrition_logs (
      id TEXT PRIMARY KEY NOT NULL,
      log_date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      name TEXT NOT NULL,
      portion_grams INTEGER NOT NULL DEFAULT 100,
      calories INTEGER NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      carbs_g REAL NOT NULL DEFAULT 0,
      fat_g REAL NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'manual',
      confidence INTEGER,
      image_uri TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_nutrition_date ON nutrition_logs(log_date);

    CREATE TABLE IF NOT EXISTS saved_foods (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL UNIQUE,
      kcal_per_100g REAL NOT NULL DEFAULT 0,
      protein_per_100g REAL NOT NULL DEFAULT 0,
      carbs_per_100g REAL NOT NULL DEFAULT 0,
      fat_per_100g REAL NOT NULL DEFAULT 0,
      last_portion_grams INTEGER NOT NULL DEFAULT 100,
      use_count INTEGER NOT NULL DEFAULT 1,
      last_used_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_saved_foods_used ON saved_foods(last_used_at);

    CREATE TABLE IF NOT EXISTS saved_meals (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      default_meal_type TEXT NOT NULL DEFAULT 'lunch',
      items_json TEXT NOT NULL,
      total_calories INTEGER NOT NULL DEFAULT 0,
      total_protein_g REAL NOT NULL DEFAULT 0,
      total_carbs_g REAL NOT NULL DEFAULT 0,
      total_fat_g REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS biomechanics_profiles (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      exercise_id TEXT,
      exercise_name TEXT NOT NULL,
      gym_label TEXT NOT NULL DEFAULT '',
      movement_pattern TEXT,
      resistance_type TEXT NOT NULL,
      load_arm_m REAL NOT NULL,
      effort_arm_m REAL NOT NULL,
      start_angle_deg REAL NOT NULL,
      end_angle_deg REAL NOT NULL,
      load_offset_deg REAL NOT NULL DEFAULT 0,
      arm_tare_kg REAL NOT NULL DEFAULT 0,
      pulley_ratio INTEGER NOT NULL DEFAULT 1,
      cam_curve_factor REAL NOT NULL DEFAULT 0,
      concentric_time_sec REAL NOT NULL DEFAULT 1.5,
      default_reps INTEGER NOT NULL DEFAULT 10,
      notes TEXT NOT NULL DEFAULT '',
      image_uri TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bio_exercise ON biomechanics_profiles(exercise_id);

    CREATE TABLE IF NOT EXISTS body_metrics (
      id TEXT PRIMARY KEY NOT NULL,
      recorded_at TEXT NOT NULL,
      weight_kg REAL,
      waist_cm REAL,
      chest_cm REAL,
      arm_cm REAL,
      thigh_cm REAL,
      hips_cm REAL,
      shoulders_cm REAL,
      note TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_metrics_date ON body_metrics(recorded_at);

    CREATE TABLE IF NOT EXISTS body_measurements (
      id TEXT PRIMARY KEY NOT NULL,
      recorded_at TEXT NOT NULL UNIQUE,
      weight_kg REAL,
      waist_cm REAL,
      neck_cm REAL,
      hips_cm REAL,
      chest_cm REAL,
      shoulders_cm REAL,
      arm_cm REAL,
      thigh_cm REAL,
      calf_cm REAL,
      note TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_body_measurements_date ON body_measurements(recorded_at);

    CREATE TABLE IF NOT EXISTS progress_photos (
      id TEXT PRIMARY KEY NOT NULL,
      local_uri TEXT NOT NULL,
      captured_at TEXT NOT NULL,
      imported_at TEXT NOT NULL,
      weight_kg REAL,
      pose TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      is_private INTEGER NOT NULL DEFAULT 1,
      date_source TEXT NOT NULL DEFAULT 'camera'
    );
    CREATE INDEX IF NOT EXISTS idx_photos_captured ON progress_photos(captured_at);

    CREATE TABLE IF NOT EXISTS friends (
      id TEXT PRIMARY KEY NOT NULL,
      username TEXT NOT NULL,
      display_name TEXT NOT NULL,
      friend_code TEXT NOT NULL,
      status TEXT NOT NULL,
      direction TEXT NOT NULL,
      shares_workouts INTEGER NOT NULL DEFAULT 0,
      shares_nutrition INTEGER NOT NULL DEFAULT 0,
      shares_photos INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS social_feed (
      id TEXT PRIMARY KEY NOT NULL,
      friend_id TEXT NOT NULL,
      friend_name TEXT NOT NULL,
      friend_username TEXT NOT NULL,
      item_type TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      meta_value TEXT NOT NULL,
      photo_preview_color TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

async function runSeedIfNeeded(db: SQLite.SQLiteDatabase): Promise<void> {
  const existingProfile = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM user_profile WHERE id = 'local_user'"
  );
  if (!existingProfile) {
    await db.runAsync(
      `INSERT INTO user_profile
        (id, display_name, username, friend_code, goal_calories, goal_protein_g, goal_carbs_g, goal_fat_g,
         share_workouts, share_nutrition, share_progress_photos, created_at)
       VALUES ('local_user', 'Atleta', 'atleta_iron', ?, 2400, 165, 260, 75, 0, 0, 0, ?)`,
      [generateFriendCode(), new Date().toISOString()]
    );
  }

  const meta = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = 'seed_version'"
  );
  const exCount = await db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM exercises');

  if (meta?.value === SEED_VERSION && (exCount?.cnt ?? 0) > 100) {
    return;
  }

  // Caricamento dataset offline free-exercise-db
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const rawExercises = require('../../../assets/data/free-exercise-db.json') as RawExerciseJson[];

  await db.withTransactionAsync(async () => {
    const stmt = await db.prepareAsync(
      `INSERT OR IGNORE INTO exercises
        (id, name, force, level, mechanic, equipment, primary_muscle, primary_muscles, secondary_muscles, instructions, category, images, is_custom)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    );
    try {
      for (const ex of rawExercises) {
        if (!ex?.id || !ex?.name) continue;
        const primaryList = Array.isArray(ex.primaryMuscles) ? ex.primaryMuscles : [];
        const primaryMuscle = primaryList[0] ?? 'other';
        await stmt.executeAsync([
          ex.id,
          ex.name,
          ex.force ?? null,
          ex.level ?? 'beginner',
          ex.mechanic ?? null,
          ex.equipment ?? 'body only',
          primaryMuscle,
          JSON.stringify(primaryList),
          JSON.stringify(Array.isArray(ex.secondaryMuscles) ? ex.secondaryMuscles : []),
          JSON.stringify(Array.isArray(ex.instructions) ? ex.instructions : []),
          ex.category ?? 'strength',
          JSON.stringify(Array.isArray(ex.images) ? ex.images : []),
        ]);
      }
    } finally {
      await stmt.finalizeAsync();
    }

    const now = new Date().toISOString();
    const tplCount = await db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM workout_templates'
    );
    if ((tplCount?.cnt ?? 0) === 0) {
      for (const tpl of DEFAULT_TEMPLATES) {
        await db.runAsync(
          `INSERT OR IGNORE INTO workout_templates
            (id, name, description, estimated_minutes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [tpl.id, tpl.name, tpl.description, tpl.estimatedMinutes, now, now]
        );
        for (let i = 0; i < tpl.exercises.length; i++) {
          const ex = tpl.exercises[i];
          await db.runAsync(
            `INSERT OR IGNORE INTO workout_template_exercises
              (id, template_id, exercise_id, exercise_name, sort_order, target_sets, target_reps, rest_seconds)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              `${tpl.id}_ex_${i}`,
              tpl.id,
              ex.exerciseId,
              ex.exerciseName,
              i,
              ex.targetSets,
              ex.targetReps,
              ex.restSeconds,
            ]
          );
        }
      }
    }

    const bioCount = await db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM biomechanics_profiles'
    );
    if ((bioCount?.cnt ?? 0) === 0) {
      for (const p of DEFAULT_BIOMECHANICS_PROFILES) {
        await db.runAsync(
          `INSERT OR IGNORE INTO biomechanics_profiles
            (id, name, exercise_id, exercise_name, gym_label, movement_pattern, resistance_type, load_arm_m, effort_arm_m,
             start_angle_deg, end_angle_deg, load_offset_deg, arm_tare_kg, pulley_ratio,
             cam_curve_factor, concentric_time_sec, default_reps, notes, image_uri, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
          [
            p.id,
            p.name,
            p.exerciseId,
            p.exerciseName,
            p.gymLabel,
            p.movementPattern ?? null,
            p.resistanceType,
            p.loadArmM,
            p.effortArmM,
            p.startAngleDeg,
            p.endAngleDeg,
            p.loadOffsetDeg,
            p.armTareKg,
            p.pulleyRatio,
            p.camCurveFactor,
            p.concentricTimeSec,
            p.defaultReps,
            p.notes,
            p.createdAt,
          ]
        );
      }
    }

    const friendsCount = await db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM friends'
    );
    if ((friendsCount?.cnt ?? 0) === 0) {
      for (const f of DEFAULT_DEMO_FRIENDS) {
        await db.runAsync(
          `INSERT OR IGNORE INTO friends
            (id, username, display_name, friend_code, status, direction, shares_workouts, shares_nutrition, shares_photos, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            f.id,
            f.username,
            f.displayName,
            f.friendCode,
            f.status,
            f.direction,
            f.sharesWorkouts ? 1 : 0,
            f.sharesNutrition ? 1 : 0,
            f.sharesPhotos ? 1 : 0,
            f.updatedAt,
          ]
        );
      }
      for (const item of DEFAULT_DEMO_FEED) {
        await db.runAsync(
          `INSERT OR IGNORE INTO social_feed
            (id, friend_id, friend_name, friend_username, item_type, title, summary, meta_value, photo_preview_color, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.id,
            item.friendId,
            item.friendName,
            item.friendUsername,
            item.type,
            item.title,
            item.summary,
            item.metaValue,
            item.photoPreviewColor ?? null,
            item.createdAt,
          ]
        );
      }
    }

    await db.runAsync(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seed_version', ?)",
      [SEED_VERSION]
    );
  });
}
