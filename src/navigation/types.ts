import type {
  Exercise,
  ProgressPhoto,
  ScannedMachineResult,
  WorkoutSession,
} from '../types/models';

export type MainTabParamList = {
  HomeTab: undefined;
  WorkoutTab: undefined;
  NutritionTab: undefined;
  ProgressSocialTab: undefined;
  ProfileTab: undefined;
};

export interface ActiveSwapContext {
  sessionId: string;
  oldExerciseId: string;
  oldExerciseName: string;
  currentWeightKg: number;
}

export type RootStackParamList = {
  MainTabs: undefined;
  Settings: undefined;
  ActiveWorkout: { sessionId?: string; templateId?: string } | undefined;
  TemplateEditor: { templateId?: string } | undefined;
  ExerciseDetail: { exerciseId: string; exercise?: Exercise };
  BiomechanicsLab: {
    profileId?: string;
    exerciseId?: string;
    exerciseName?: string;
    scannedDraft?: ScannedMachineResult;
    imageUri?: string;
  } | undefined;
  MachineScanner: undefined;
  LoadConverter: {
    sourceProfileId?: string;
    sourceExerciseName?: string;
    sourceWeightKg?: number;
    activeSwap?: ActiveSwapContext;
  } | undefined;
  FoodScanner: { logDate?: string } | undefined;
  ProgressPhotoCapture: { initialPose?: 'front' | 'side' | 'back' } | undefined;
  PhotoCompare: { initialPhotoIds?: [string, string] } | undefined;
  PhotoDetail: { photoId: string; photo?: ProgressPhoto };
  MuscleRecap: undefined;
  ExercisesLibrary: undefined;
  WorkoutDetail: { sessionId: string; session?: WorkoutSession };
};
