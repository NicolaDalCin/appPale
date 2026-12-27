import { LocalSocialRepository } from './social/localSocialRepository';
import type { SocialRepository } from './social/types';
import { LocalMediaStorage } from './storage/localMediaStorage';
import { getDatabase } from './storage/sqlite/database';
import { SqliteBiomechanicsRepository } from './storage/sqlite/sqliteBiomechanicsRepository';
import { SqliteExerciseRepository } from './storage/sqlite/sqliteExerciseRepository';
import { SqliteNutritionRepository } from './storage/sqlite/sqliteNutritionRepository';
import { SqliteProfileRepository } from './storage/sqlite/sqliteProfileRepository';
import { SqliteProgressRepository } from './storage/sqlite/sqliteProgressRepository';
import { SqliteWorkoutRepository } from './storage/sqlite/sqliteWorkoutRepository';
import type {
  BiomechanicsRepository,
  ExerciseRepository,
  NutritionRepository,
  ProfileRepository,
  ProgressRepository,
  WorkoutRepository,
} from './storage/types';
import { LocalSyncService } from './sync/localSyncService';
import type { SyncService } from './sync/types';

export interface AppServices {
  exercises: ExerciseRepository;
  workouts: WorkoutRepository;
  nutrition: NutritionRepository;
  biomechanics: BiomechanicsRepository;
  progress: ProgressRepository;
  profile: ProfileRepository;
  social: SocialRepository;
  sync: SyncService;
  media: LocalMediaStorage;
}

let cachedServices: AppServices | null = null;
let initPromise: Promise<AppServices> | null = null;

/**
 * Container centrale Repository Pattern (100% locale/offline).
 * TODO: Firebase - Quando collegherai Firebase (Auth, Firestore, Storage),
 * istanzia qui le implementazioni Firebase al posto di quelle SQLite/locali.
 */
export async function initServices(): Promise<AppServices> {
  if (cachedServices) return cachedServices;
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDatabase();
      const services: AppServices = {
        exercises: new SqliteExerciseRepository(db),
        workouts: new SqliteWorkoutRepository(db),
        nutrition: new SqliteNutritionRepository(db),
        biomechanics: new SqliteBiomechanicsRepository(db),
        progress: new SqliteProgressRepository(db),
        profile: new SqliteProfileRepository(db),
        social: new LocalSocialRepository(db),
        sync: new LocalSyncService(),
        media: new LocalMediaStorage(),
      };
      cachedServices = services;
      return services;
    })();
  }
  return initPromise;
}

export function getServices(): AppServices {
  if (!cachedServices) {
    throw new Error('Services not initialized. Call initServices() first.');
  }
  return cachedServices;
}
