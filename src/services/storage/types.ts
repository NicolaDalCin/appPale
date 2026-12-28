import type {
  BiomechanicsProfile,
  BodyMetric,
  DailyNutritionSummary,
  Exercise,
  ExerciseFilter,
  LastExercisePerformance,
  NutritionEntry,
  NutritionGoals,
  PhotoPose,
  ProgressPhoto,
  SavedFood,
  SavedMeal,
  SavedMealItem,
  UserProfile,
  WorkoutSession,
  WorkoutSet,
  WorkoutStats,
  WorkoutTemplate,
} from '../../types/models';
import type { ExerciseBaseline, HistoricalSetEntry } from '../analytics/progressionEngine';

// TODO: Firebase - Sostituire le implementazioni SQLite in src/services/index.ts
// con provider Firestore/Storage mantenendo intatte queste interfacce.

export interface ExerciseRepository {
  count(): Promise<number>;
  search(filter?: ExerciseFilter): Promise<Exercise[]>;
  getById(id: string): Promise<Exercise | null>;
  getFilterOptions(): Promise<{ muscles: string[]; equipment: string[] }>;
  createCustom(input: Omit<Exercise, 'id' | 'isCustom'>): Promise<Exercise>;
  updateCustom(
    id: string,
    patch: Partial<
      Pick<
        Exercise,
        'name' | 'primaryMuscles' | 'secondaryMuscles' | 'equipment' | 'movementPattern' | 'instructions'
      >
    >
  ): Promise<Exercise>;
  deleteCustom(id: string): Promise<void>;
}

export interface WorkoutRepository {
  listTemplates(): Promise<WorkoutTemplate[]>;
  getTemplateById(id: string): Promise<WorkoutTemplate | null>;
  saveTemplate(
    input: Omit<WorkoutTemplate, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<WorkoutTemplate>;
  deleteTemplate(id: string): Promise<void>;

  startSession(template?: WorkoutTemplate | null, customName?: string): Promise<WorkoutSession>;
  getActiveSession(): Promise<WorkoutSession | null>;
  getSessionById(id: string): Promise<WorkoutSession | null>;
  listRecentSessions(limit?: number): Promise<WorkoutSession[]>;
  upsertSet(set: WorkoutSet): Promise<WorkoutSet>;
  deleteSet(setId: string): Promise<void>;
  replaceExerciseInSession(
    sessionId: string,
    oldExerciseId: string,
    newExerciseId: string,
    newExerciseName: string,
    suggestedWeightKg: number
  ): Promise<WorkoutSet[]>;
  finishSession(sessionId: string, notes?: string): Promise<WorkoutSession>;
  discardSession(sessionId: string): Promise<void>;

  getLastPerformanceForExercise(exerciseId: string): Promise<LastExercisePerformance | null>;
  getExerciseHistorySets(exerciseId: string): Promise<HistoricalSetEntry[]>;
  getAllCompletedSetsWithDate(): Promise<HistoricalSetEntry[]>;
  getExerciseSummaryMap(): Promise<Record<string, ExerciseBaseline>>;
  listRecentExerciseIds(limit?: number): Promise<string[]>;
  importSessionsBulk(
    sessions: WorkoutSession[]
  ): Promise<{ imported: number; skippedDuplicates: number; setsImported: number }>;
  deleteHevyImportedSessions(): Promise<number>;
  updateExerciseSessionLog(
    sessionId: string,
    exerciseId: string,
    payload: {
      dateKey: string;
      sessionName: string;
      gymName?: string;
      excludeFrom1RM?: boolean;
      sets: Array<{ id?: string; weightKg: number; reps: number; rpe: number | null; isFailure: boolean }>;
    }
  ): Promise<void>;
  deleteExerciseFromSession(sessionId: string, exerciseId: string): Promise<void>;
  startSessionFromPastSession(pastSessionId: string): Promise<WorkoutSession>;
  updateSessionMetadata(
    sessionId: string,
    patch: {
      name?: string;
      dateKey?: string;
      gymName?: string;
      notes?: string;
      excludeFrom1RM?: boolean;
    }
  ): Promise<WorkoutSession>;
  getStats(): Promise<WorkoutStats>;
}

export interface NutritionRepository {
  getDailySummary(logDate: string): Promise<DailyNutritionSummary>;
  addEntry(entry: Omit<NutritionEntry, 'id' | 'createdAt'>): Promise<NutritionEntry>;
  updateEntry(entry: NutritionEntry): Promise<NutritionEntry>;
  deleteEntry(id: string): Promise<void>;
  getGoals(): Promise<NutritionGoals>;
  updateGoals(goals: NutritionGoals): Promise<NutritionGoals>;

  listSavedFoods(query?: string, limit?: number): Promise<SavedFood[]>;
  upsertSavedFoodFromEntry(entry: {
    name: string;
    portionGrams: number;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  }): Promise<SavedFood>;
  deleteSavedFood(id: string): Promise<void>;

  listSavedMeals(): Promise<SavedMeal[]>;
  saveMealTemplate(input: {
    name: string;
    defaultMealType: NutritionEntry['mealType'];
    items: SavedMealItem[];
  }): Promise<SavedMeal>;
  deleteSavedMeal(id: string): Promise<void>;
  applySavedMeal(
    mealId: string,
    logDate: string,
    targetMealType: NutritionEntry['mealType']
  ): Promise<number>;
  copyMealFromDate(
    fromDate: string,
    toDate: string,
    mealType: NutritionEntry['mealType']
  ): Promise<number>;
  listRecentDailyTotals(
    days?: number
  ): Promise<Array<{ logDate: string; calories: number; proteinG: number; carbsG: number; fatG: number }>>;
}

export interface BiomechanicsRepository {
  listProfiles(): Promise<BiomechanicsProfile[]>;
  getProfileById(id: string): Promise<BiomechanicsProfile | null>;
  findByExerciseId(exerciseId: string): Promise<BiomechanicsProfile | null>;
  saveProfile(
    input: Omit<BiomechanicsProfile, 'id' | 'createdAt'> & { id?: string }
  ): Promise<BiomechanicsProfile>;
  deleteProfile(id: string): Promise<void>;
}

export interface ProgressRepository {
  listBodyMetrics(limit?: number): Promise<BodyMetric[]>;
  getBodyMetricByDate(recordedAt: string): Promise<BodyMetric | null>;
  saveBodyMetric(input: Omit<BodyMetric, 'id'> & { id?: string }): Promise<BodyMetric>;
  upsertWeightForDate(recordedAt: string, weightKg: number): Promise<void>;
  deleteBodyMetric(id: string): Promise<void>;

  listPhotos(pose?: PhotoPose | 'all'): Promise<ProgressPhoto[]>;
  getPhotoById(id: string): Promise<ProgressPhoto | null>;
  getLatestPhotoForPose(pose: PhotoPose): Promise<ProgressPhoto | null>;
  addPhoto(input: Omit<ProgressPhoto, 'id' | 'importedAt'>): Promise<ProgressPhoto>;
  updatePhoto(
    id: string,
    patch: Partial<Pick<ProgressPhoto, 'capturedAt' | 'weightKg' | 'pose' | 'note' | 'isPrivate' | 'dateSource'>>
  ): Promise<ProgressPhoto>;
  deletePhoto(id: string): Promise<void>;
}

export interface ProfileRepository {
  getProfile(): Promise<UserProfile>;
  updateProfile(
    patch: Partial<
      Pick<UserProfile, 'displayName' | 'username' | 'defaultGymName' | 'fitnessGoal' | 'sex' | 'heightCm'>
    >
  ): Promise<UserProfile>;
}

export interface MediaStorageProvider {
  // TODO: Firebase Storage - caricare il file su gs://... e restituire downloadURL
  savePhoto(sourceUri: string, photoId: string): Promise<string>;
  deletePhoto(localUri: string): Promise<void>;
}
