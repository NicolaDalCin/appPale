import type { MovementPattern } from '../utils/movementPattern';

export const EXERCISE_IMAGE_BASE_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

export interface Exercise {
  id: string;
  name: string;
  force: string | null;
  level: string;
  mechanic: string | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  category: string;
  images: string[];
  isCustom: boolean;
  movementPattern?: MovementPattern;
}

export interface ExerciseFilter {
  query?: string;
  muscle?: string;
  muscles?: string[];
  equipment?: string;
  level?: string;
  onlyCustom?: boolean;
  limit?: number;
  offset?: number;
}

export interface TemplateExercise {
  id: string;
  templateId: string;
  exerciseId: string;
  exerciseName: string;
  sortOrder: number;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  biomechanicsProfileId?: string | null;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  description: string;
  estimatedMinutes: number;
  exercises: TemplateExercise[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutSet {
  id: string;
  sessionId: string;
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  rpe: number | null;
  isFailure: boolean;
  completed: boolean;
  restSeconds: number;
  completedAt: string | null;
}

export interface WorkoutSession {
  id: string;
  templateId: string | null;
  name: string;
  startedAt: string;
  finishedAt: string | null;
  durationSec: number;
  totalVolumeKg: number;
  notes: string;
  gymName?: string;
  excludeFrom1RM?: boolean;
  sets: WorkoutSet[];
}

export interface LastExercisePerformance {
  exerciseId: string;
  weightKg: number;
  reps: number;
  rpe: number | null;
  isFailure: boolean;
  sessionDate: string;
}

export interface WeeklyVolumePoint {
  weekLabel: string;
  volumeKg: number;
  sessionsCount: number;
}

export interface WorkoutStats {
  streakDays: number;
  sessionsThisWeek: number;
  totalSessions: number;
  volumeThisWeekKg: number;
  weeklySeries: WeeklyVolumePoint[];
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface NutritionEntry {
  id: string;
  logDate: string; // YYYY-MM-DD
  mealType: MealType;
  name: string;
  portionGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: 'manual' | 'ai_scan';
  confidence?: number | null;
  imageUri?: string | null;
  createdAt: string;
}

export interface NutritionGoals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface DailyNutritionSummary {
  logDate: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  entries: NutritionEntry[];
}

export interface SavedFood {
  id: string;
  name: string;
  normalizedName: string;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  lastPortionGrams: number;
  useCount: number;
  lastUsedAt: string;
}

export interface SavedMealItem {
  name: string;
  portionGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface SavedMeal {
  id: string;
  name: string;
  defaultMealType: MealType;
  items: SavedMealItem[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  createdAt: string;
}

export interface ScannedFoodResult {
  dishName: string;
  ingredients: string[];
  portionGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  confidence: number; // 0..100
  notes: string;
  isSimulation?: boolean;
}

export type ResistanceType =
  | 'plate_loaded_lever'
  | 'variable_cam'
  | 'cable_pulley'
  | 'free_weight_tbar';

export interface BiomechanicsProfile {
  id: string;
  name: string;
  exerciseId: string | null;
  exerciseName: string;
  gymLabel: string;
  movementPattern?: MovementPattern;
  resistanceType: ResistanceType;
  loadArmM: number; // L_load (m)
  effortArmM: number; // L_effort (m)
  startAngleDeg: number; // theta_0 (gradi rispetto all'orizzontale)
  endAngleDeg: number; // theta_1
  loadOffsetDeg: number; // offset angolare tra braccio carico e impugnatura
  armTareKg: number; // tara braccio meccanico in kg
  pulleyRatio: 1 | 2; // 1 = 1:1, 2 = 1:2 (dimezza forza percepita, raddoppia corsa)
  camCurveFactor: number; // -0.35..0.35 modulazione camma (0 = neutro)
  concentricTimeSec: number; // default 1.5s
  defaultReps: number;
  notes: string;
  imageUri?: string | null;
  createdAt: string;
}

export interface ForceCurvePoint {
  progressPct: number; // 0..100
  angleDeg: number;
  displacementM: number;
  forceN: number;
  forceKgEq: number;
  powerW: number;
}

export type CurveProfileShape = 'ascending' | 'descending' | 'bell' | 'flat';

export interface ForceCurveAnalysis {
  nominalLoadKg: number;
  effectiveMassKg: number; // nominal + tare
  points: ForceCurvePoint[];
  avgForceN: number;
  peakForceN: number;
  minForceN: number;
  avgForceKgEq: number;
  peakForceKgEq: number;
  minForceKgEq: number;
  peakProgressPct: number;
  minProgressPct: number;
  romMeters: number;
  workPerRepJ: number;
  avgPowerW: number;
  peakPowerW: number;
  totalSetEnergyJ: number;
  reps: number;
  concentricTimeSec: number;
  shape: CurveProfileShape;
}

export interface LoadConversionResult {
  sourceProfile: BiomechanicsProfile;
  targetProfile: BiomechanicsProfile;
  sourceLoadKg: number;
  sourceAnalysis: ForceCurveAnalysis;
  targetNormalized10: ForceCurveAnalysis;
  equivalentLoadByWorkKg: number;
  equivalentLoadByPeakKg: number;
  recommendedLoadKg: number;
  recommendedRounded25Kg: number;
  targetMatchedWorkAnalysis: ForceCurveAnalysis;
  targetMatchedPeakAnalysis: ForceCurveAnalysis;
  profileDifferenceNote: string;
}

export interface ScannedMachineResult {
  machineName: string;
  matchedExerciseId: string | null;
  matchedExerciseName: string;
  resistanceType: ResistanceType;
  loadArmM: number;
  effortArmM: number;
  startAngleDeg: number;
  endAngleDeg: number;
  loadOffsetDeg: number;
  armTareKg: number;
  pulleyRatio: 1 | 2;
  camCurveFactor: number;
  confidence: number; // 0..100
  reasoning: string;
  isSimulation?: boolean;
}

export interface BodyMetric {
  id: string;
  recordedAt: string; // YYYY-MM-DD
  weightKg: number | null;
  waistCm: number | null;
  neckCm: number | null;
  chestCm: number | null;
  armCm: number | null;
  thighCm: number | null;
  calfCm: number | null;
  hipsCm: number | null;
  shouldersCm: number | null;
  note: string;
}

export type PhotoPose = 'front' | 'side' | 'back';

export interface ProgressPhoto {
  id: string;
  localUri: string;
  capturedAt: string; // YYYY-MM-DD (data reale scatto)
  importedAt: string; // ISO timestamp
  weightKg: number | null;
  pose: PhotoPose;
  note: string;
  isPrivate: boolean;
  dateSource: 'camera' | 'exif' | 'manual';
}

export interface PrivacySettings {
  shareWorkouts: boolean; // default false
  shareNutrition: boolean; // default false
  shareProgressPhotos: boolean; // default false
}

export type FitnessGoal = 'hypertrophy' | 'aesthetics' | 'strength' | 'recomp' | 'longevity';
export type BiologicalSex = 'male' | 'female' | 'other';

export interface UserProfile {
  id: string;
  displayName: string;
  username: string;
  friendCode: string;
  defaultGymName: string;
  fitnessGoal: FitnessGoal;
  sex: BiologicalSex;
  heightCm: number | null;
  goals: NutritionGoals;
  privacy: PrivacySettings;
  createdAt: string;
}

export type FriendStatus = 'pending' | 'accepted' | 'blocked';

export interface FriendRelation {
  id: string;
  username: string;
  displayName: string;
  friendCode: string;
  status: FriendStatus;
  direction: 'incoming' | 'outgoing';
  sharesWorkouts: boolean;
  sharesNutrition: boolean;
  sharesPhotos: boolean;
  updatedAt: string;
}

export type FeedItemType = 'workout' | 'nutrition' | 'photo';

export interface SocialFeedItem {
  id: string;
  friendId: string;
  friendName: string;
  friendUsername: string;
  type: FeedItemType;
  title: string;
  summary: string;
  metaValue: string;
  photoPreviewColor?: string;
  createdAt: string;
}

export type AIProvider = 'gemini' | 'openai';
