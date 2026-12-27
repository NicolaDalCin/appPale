import type { BiomechanicsProfile, Exercise } from '../types/models';
import { getPrimaryMuscleGroup } from './muscles';

export type MovementPattern =
  | 'horizontal_push'
  | 'incline_push'
  | 'decline_push'
  | 'chest_isolation'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'squat'
  | 'lunge'
  | 'hinge'
  | 'leg_extension'
  | 'leg_curl'
  | 'calf'
  | 'isolation_shoulders'
  | 'isolation_biceps'
  | 'isolation_triceps'
  | 'core'
  | 'other';

const PATTERN_LABELS_IT: Record<MovementPattern, string> = {
  horizontal_push: 'Spinta orizzontale',
  incline_push: 'Spinta inclinata',
  decline_push: 'Spinta declinata',
  chest_isolation: 'Isolamento petto',
  vertical_push: 'Spinta verticale',
  horizontal_pull: 'Tirata orizzontale',
  vertical_pull: 'Tirata verticale',
  squat: 'Accosciata',
  lunge: 'Affondo',
  hinge: 'Estensione anca',
  leg_extension: 'Estensione ginocchio',
  leg_curl: 'Flessione ginocchio',
  calf: 'Polpacci',
  isolation_shoulders: 'Isolamento spalle',
  isolation_biceps: 'Isolamento bicipiti',
  isolation_triceps: 'Isolamento tricipiti',
  core: 'Core',
  other: 'Altro',
};

export function getMovementPatternLabelIt(pattern: MovementPattern): string {
  return PATTERN_LABELS_IT[pattern] ?? 'Altro';
}

export function classifyMovementPattern(
  exercise: Pick<Exercise, 'name' | 'primaryMuscles' | 'mechanic' | 'force'>
): MovementPattern {
  const name = (exercise.name ?? '').toLowerCase();
  const primary = (exercise.primaryMuscles?.[0] ?? '').toLowerCase();
  const mechanic = (exercise.mechanic ?? '').toLowerCase();

  // Isolamenti braccia
  if (
    primary === 'biceps' ||
    primary === 'forearms' ||
    /\b(curl|preacher|hammer curl|concentration curl)\b/.test(name)
  ) {
    return 'isolation_biceps';
  }

  if (
    primary === 'triceps' ||
    /\b(pushdown|tricep|triceps|skullcrusher|skull crusher|kickback|french press|overhead extension)\b/.test(
      name
    )
  ) {
    return 'isolation_triceps';
  }

  // Petto
  if (primary === 'chest') {
    if (/\b(fly|flye|crossover|cross-over|pec deck|pullover|squeeze)\b/.test(name)) {
      return 'chest_isolation';
    }
    if (/\b(incline|upper chest)\b/.test(name)) {
      return 'incline_push';
    }
    if (/\b(decline|lower chest|dip)\b/.test(name)) {
      return 'decline_push';
    }
    if (/\b(press|bench|push-up|pushup|push up|chest press|floor press)\b/.test(name)) {
      return 'horizontal_push';
    }
    return mechanic === 'isolation' ? 'chest_isolation' : 'horizontal_push';
  }

  // Spalle
  if (primary === 'shoulders' || primary === 'neck') {
    if (
      /\b(lateral raise|front raise|rear delt|reverse fly|face pull|shrug|upright|external rotation|internal rotation|y raise|raise)\b/.test(
        name
      )
    ) {
      return 'isolation_shoulders';
    }
    if (
      /\b(overhead|shoulder press|military press|arnold|push press|landmine press|handstand|pike press|behind the neck)\b/.test(
        name
      )
    ) {
      return 'vertical_push';
    }
    return mechanic === 'compound' ? 'vertical_push' : 'isolation_shoulders';
  }

  // Schiena
  if (primary === 'lats' || primary === 'middle back' || primary === 'traps') {
    if (primary === 'traps' && /\bshrug\b/.test(name)) {
      return 'isolation_shoulders';
    }
    if (
      /\b(pulldowns?|pull-?downs?|pull\s*-?\s*ups?|chin\s*-?\s*ups?|lat pull|assisted pull)\b/.test(
        name
      )
    ) {
      return 'vertical_pull';
    }
    if (/\b(pullover|straight-arm|straight arm)\b/.test(name)) {
      return 'vertical_pull';
    }
    return 'horizontal_pull';
  }

  if (primary === 'lower back') {
    return 'hinge';
  }

  // Gambe
  if (primary === 'calves') {
    return 'calf';
  }

  if (primary === 'quadriceps') {
    if (/\b(leg extension|knee extension)\b/.test(name)) {
      return 'leg_extension';
    }
    if (/\b(lunge|split squat|bulgarian|step-up|step up)\b/.test(name)) {
      return 'lunge';
    }
    return 'squat';
  }

  if (primary === 'hamstrings' || primary === 'glutes') {
    if (/\b(leg curl|hamstring curl|nordic|glute-ham)\b/.test(name)) {
      return 'leg_curl';
    }
    if (/\b(lunge|split squat|bulgarian|step-up|step up)\b/.test(name)) {
      return 'lunge';
    }
    if (/\b(squat|leg press|hack squat)\b/.test(name)) {
      return 'squat';
    }
    return 'hinge';
  }

  if (primary === 'adductors' || primary === 'abductors') {
    return mechanic === 'isolation' ? 'leg_extension' : 'squat';
  }

  // Addome
  if (primary === 'abdominals') {
    return 'core';
  }

  // Fallback da nome
  if (/\b(row|pulley|t-bar)\b/.test(name)) return 'horizontal_pull';
  if (/\b(pulldowns?|pull\s*-?\s*ups?|chin\s*-?\s*ups?)\b/.test(name)) return 'vertical_pull';
  if (/\b(deadlift|rdl|romanian|hip thrust|good morning)\b/.test(name)) return 'hinge';
  if (/\b(squat|leg press)\b/.test(name)) return 'squat';
  if (/\b(bench|chest press|push-up)\b/.test(name)) return 'horizontal_push';
  return 'other';
}

export function getProfileMovementPattern(
  profile: Pick<BiomechanicsProfile, 'movementPattern' | 'name' | 'exerciseName'>,
  linkedExercise?: Pick<Exercise, 'name' | 'primaryMuscles' | 'mechanic' | 'force'> | null
): MovementPattern {
  if (profile.movementPattern && profile.movementPattern !== 'other') {
    return profile.movementPattern;
  }
  if (linkedExercise) {
    return classifyMovementPattern(linkedExercise);
  }
  return classifyMovementPattern({
    name: `${profile.name} ${profile.exerciseName}`,
    primaryMuscles: inferPrimaryMuscleFromName(`${profile.name} ${profile.exerciseName}`),
    mechanic: null,
    force: null,
  });
}

function inferPrimaryMuscleFromName(raw: string): string[] {
  const n = raw.toLowerCase();
  if (/panca|bench|chest|pec|fly|croci|push-?up/.test(n)) return ['chest'];
  if (/lat|pull-?up|chin-?up|trazion|row|remat|pulley|t-bar/.test(n)) return ['lats'];
  if (/squat|leg press|hack|quad|leg ext/.test(n)) return ['quadriceps'];
  if (/deadlift|stacc|rdl|romanian|hip thrust|leg curl|glute|hamstring/.test(n)) return ['hamstrings'];
  if (/shoulder|spall|military|overhead|arnold|lateral|alzate/.test(n)) return ['shoulders'];
  if (/bicep|curl/.test(n)) return ['biceps'];
  if (/tricep|pushdown|french|skull/.test(n)) return ['triceps'];
  if (/calv|polpacc/.test(n)) return ['calves'];
  if (/crunch|plank|ab|addom/.test(n)) return ['abdominals'];
  return [];
}

/**
 * Due esercizi sono biomeccanicamente confrontabili SOLO se condividono
 * lo stesso movementPattern E lo stesso distretto muscolare primario.
 */
export function areExercisesBiomechanicallyComparable(
  source: Pick<Exercise, 'name' | 'primaryMuscles' | 'mechanic' | 'force'>,
  target: Pick<Exercise, 'name' | 'primaryMuscles' | 'mechanic' | 'force'>
): boolean {
  const patternA = classifyMovementPattern(source);
  const patternB = classifyMovementPattern(target);
  if (patternA === 'other' || patternB === 'other') return false;
  if (patternA !== patternB) return false;
  return getPrimaryMuscleGroup(source) === getPrimaryMuscleGroup(target);
}

/**
 * Due profili biomeccanici sono confrontabili solo se hanno lo stesso pattern motorio
 * (e se collegati a esercizi, anche stesso distretto primario).
 */
export function areProfilesComparable(
  source: BiomechanicsProfile,
  target: BiomechanicsProfile,
  exerciseMap?: Map<string, Exercise>
): boolean {
  const srcEx = source.exerciseId ? exerciseMap?.get(source.exerciseId) : undefined;
  const tgtEx = target.exerciseId ? exerciseMap?.get(target.exerciseId) : undefined;
  const patA = getProfileMovementPattern(source, srcEx);
  const patB = getProfileMovementPattern(target, tgtEx);
  if (patA === 'other' || patB === 'other') return false;
  if (patA !== patB) return false;
  if (srcEx && tgtEx) {
    return getPrimaryMuscleGroup(srcEx) === getPrimaryMuscleGroup(tgtEx);
  }
  return true;
}

/**
 * Costruisce un profilo biomeccanico predefinito sensato per qualunque esercizio di free-exercise-db,
 * così l'utente può confrontare anche esercizi compatibili che non ha ancora calibrato manualmente.
 */
export function buildDefaultProfileForExercise(exercise: Exercise): BiomechanicsProfile {
  const pattern = classifyMovementPattern(exercise);
  const equip = (exercise.equipment ?? '').toLowerCase();
  const isCable = equip === 'cable';
  const isMachine = equip === 'machine';
  const isTbar = /t-bar|tbar/.test(exercise.name.toLowerCase());

  let resistanceType: BiomechanicsProfile['resistanceType'] = 'free_weight_tbar';
  let loadArmM = 0.45;
  let effortArmM = 0.45;
  let startAngleDeg = -15;
  let endAngleDeg = 45;
  let armTareKg = 0;
  let pulleyRatio: 1 | 2 = 1;
  let camCurveFactor = 0;

  if (isCable) {
    resistanceType = 'cable_pulley';
    pulleyRatio = pattern === 'vertical_pull' ? 2 : 1;
    startAngleDeg = -18;
    endAngleDeg = 22;
  } else if (isMachine) {
    resistanceType = /chest press|leg ext|leg curl|pec/.test(exercise.name.toLowerCase())
      ? 'variable_cam'
      : 'plate_loaded_lever';
    loadArmM = 0.42;
    effortArmM = 0.54;
    armTareKg = 5;
    camCurveFactor = resistanceType === 'variable_cam' ? 0.14 : 0;
  } else if (isTbar) {
    resistanceType = 'free_weight_tbar';
    loadArmM = 1.25;
    effortArmM = 1.48;
    startAngleDeg = 18;
    endAngleDeg = 58;
    armTareKg = 10;
  } else if (pattern === 'squat' || pattern === 'hinge') {
    resistanceType = 'free_weight_tbar';
    loadArmM = 0.48;
    effortArmM = 0.5;
    startAngleDeg = -25;
    endAngleDeg = 40;
  } else if (pattern === 'horizontal_push' || pattern === 'incline_push') {
    resistanceType = 'free_weight_tbar';
    loadArmM = 0.44;
    effortArmM = 0.44;
    startAngleDeg = -10;
    endAngleDeg = 35;
  }

  return {
    id: `auto_${exercise.id}`,
    name: exercise.name,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    gymLabel: equip ? equip : 'Standard',
    movementPattern: pattern,
    resistanceType,
    loadArmM,
    effortArmM,
    startAngleDeg,
    endAngleDeg,
    loadOffsetDeg: resistanceType === 'plate_loaded_lever' ? 14 : 0,
    armTareKg,
    pulleyRatio,
    camCurveFactor,
    concentricTimeSec: 1.5,
    defaultReps: 10,
    notes: '',
    createdAt: new Date().toISOString(),
  };
}
