import type {
  BiomechanicsProfile,
  Exercise,
  ProgressPhoto,
  ScannedMachineResult,
} from '../types/models';

export type MainTabParamList = {
  HomeTab: undefined;
  WorkoutTab: undefined;
  ExercisesTab: undefined;
  NutritionTab: undefined;
  ProgressSocialTab: undefined;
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
};
