import type { Exercise } from '../types/models';

export type MuscleGroupId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'posterior'
  | 'core_calves';

export interface MuscleGroupMeta {
  id: MuscleGroupId;
  label: string;
  shortLabel: string;
  color: string;
  rawMuscles: string[];
}

export const MUSCLE_GROUPS: MuscleGroupMeta[] = [
  {
    id: 'chest',
    label: 'Petto',
    shortLabel: 'Petto',
    color: '#A3E635',
    rawMuscles: ['chest'],
  },
  {
    id: 'back',
    label: 'Schiena',
    shortLabel: 'Schiena',
    color: '#38BDF8',
    rawMuscles: ['lats', 'middle back', 'lower back', 'traps'],
  },
  {
    id: 'shoulders',
    label: 'Spalle',
    shortLabel: 'Spalle',
    color: '#F59E0B',
    rawMuscles: ['shoulders', 'neck'],
  },
  {
    id: 'biceps',
    label: 'Bicipiti',
    shortLabel: 'Bicipiti',
    color: '#C084FC',
    rawMuscles: ['biceps', 'forearms'],
  },
  {
    id: 'triceps',
    label: 'Tricipiti',
    shortLabel: 'Tricipiti',
    color: '#FB7185',
    rawMuscles: ['triceps'],
  },
  {
    id: 'quads',
    label: 'Quadricipiti',
    shortLabel: 'Quad.',
    color: '#34D399',
    rawMuscles: ['quadriceps'],
  },
  {
    id: 'posterior',
    label: 'Femorali e Glutei',
    shortLabel: 'Glutei/Fem.',
    color: '#2DD4BF',
    rawMuscles: ['hamstrings', 'glutes', 'adductors', 'abductors'],
  },
  {
    id: 'core_calves',
    label: 'Core e Polpacci',
    shortLabel: 'Core/Polp.',
    color: '#94A3B8',
    rawMuscles: ['abdominals', 'calves'],
  },
];

const RAW_TO_GROUP: Record<string, MuscleGroupId> = {};
for (const g of MUSCLE_GROUPS) {
  for (const m of g.rawMuscles) {
    RAW_TO_GROUP[m.toLowerCase()] = g.id;
  }
}

export const MUSCLE_GROUP_MAP: Record<MuscleGroupId, MuscleGroupMeta> = MUSCLE_GROUPS.reduce(
  (acc, g) => {
    acc[g.id] = g;
    return acc;
  },
  {} as Record<MuscleGroupId, MuscleGroupMeta>
);

const MUSCLE_LABELS_IT: Record<string, string> = {
  abdominals: 'Addominali',
  abductors: 'Abduttori',
  adductors: 'Adduttori',
  biceps: 'Bicipiti',
  calves: 'Polpacci',
  chest: 'Petto',
  forearms: 'Avambracci',
  glutes: 'Glutei',
  hamstrings: 'Femorali',
  lats: 'Dorsali',
  'lower back': 'Lombari',
  'middle back': 'Centro schiena',
  neck: 'Collo',
  quadriceps: 'Quadricipiti',
  shoulders: 'Spalle',
  traps: 'Trapezi',
  triceps: 'Tricipiti',
};

const EQUIPMENT_LABELS_IT: Record<string, string> = {
  barbell: 'Bilanciere',
  dumbbell: 'Manubri',
  machine: 'Macchinario',
  cable: 'Cavi',
  'body only': 'Corpo libero',
  kettlebells: 'Kettlebell',
  bands: 'Elastici',
  'e-z curl bar': 'Bilanciere EZ',
  'exercise ball': 'Fitball',
  'foam roll': 'Foam roller',
  'medicine ball': 'Palla medica',
  other: 'Altro',
};

const LEVEL_LABELS_IT: Record<string, string> = {
  beginner: 'Base',
  intermediate: 'Intermedio',
  expert: 'Avanzato',
};

export function mapRawMuscleToGroup(rawMuscle?: string | null): MuscleGroupId {
  if (!rawMuscle) return 'core_calves';
  return RAW_TO_GROUP[rawMuscle.trim().toLowerCase()] ?? 'core_calves';
}

export function getPrimaryMuscleGroup(
  exercise: Pick<Exercise, 'primaryMuscles'>
): MuscleGroupId {
  return mapRawMuscleToGroup(exercise.primaryMuscles[0]);
}

export function getMuscleGroupMeta(groupId: MuscleGroupId): MuscleGroupMeta {
  return MUSCLE_GROUP_MAP[groupId];
}

export function getMuscleLabelIt(rawMuscle?: string | null): string {
  if (!rawMuscle) return 'Altro';
  const key = rawMuscle.trim().toLowerCase();
  return MUSCLE_LABELS_IT[key] ?? rawMuscle;
}

export function getEquipmentLabelIt(equipment?: string | null): string {
  if (!equipment) return 'Corpo libero';
  const key = equipment.trim().toLowerCase();
  return EQUIPMENT_LABELS_IT[key] ?? equipment;
}

export function getLevelLabelIt(level?: string | null): string {
  if (!level) return 'Intermedio';
  const key = level.trim().toLowerCase();
  return LEVEL_LABELS_IT[key] ?? level;
}

export function getRawMusclesForGroup(groupId: MuscleGroupId): string[] {
  return MUSCLE_GROUP_MAP[groupId]?.rawMuscles ?? [];
}

export type RadarAxisId = 'back' | 'chest' | 'abs' | 'shoulders' | 'arms' | 'legs';

export interface RadarAxisMeta {
  id: RadarAxisId;
  label: string;
}

// Ordine esagonale orario partendo dall'alto (come radar chart standard)
export const RADAR_AXES: RadarAxisMeta[] = [
  { id: 'back', label: 'Schiena' },
  { id: 'chest', label: 'Petto' },
  { id: 'abs', label: 'Addome' },
  { id: 'shoulders', label: 'Spalle' },
  { id: 'arms', label: 'Braccia' },
  { id: 'legs', label: 'Gambe' },
];

export function mapRawMuscleToRadarAxis(rawMuscle?: string | null): RadarAxisId {
  const m = (rawMuscle ?? '').trim().toLowerCase();
  if (m === 'chest') return 'chest';
  if (m === 'lats' || m === 'middle back' || m === 'lower back' || m === 'traps') return 'back';
  if (m === 'abdominals') return 'abs';
  if (m === 'shoulders' || m === 'neck') return 'shoulders';
  if (m === 'biceps' || m === 'triceps' || m === 'forearms') return 'arms';
  return 'legs';
}

export const QUICK_EQUIPMENT_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Tutto' },
  { id: 'barbell', label: 'Bilanciere' },
  { id: 'dumbbell', label: 'Manubri' },
  { id: 'machine', label: 'Macchinario' },
  { id: 'cable', label: 'Cavi' },
  { id: 'body only', label: 'Corpo libero' },
  { id: 'kettlebells', label: 'Kettlebell' },
];
