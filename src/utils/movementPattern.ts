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
  const name = exercise.name.toLowerCase();
  const equip = (exercise.equipment ?? '').toLowerCase();
  const isCable = equip === 'cable' || /\b(cavo|cable|pulley)\b/.test(name);
  const isMachine = equip === 'machine' || /\b(machine|macchina|pec deck|smith|pendulum|hack squat)\b/.test(name);

  let resistanceType: BiomechanicsProfile['resistanceType'] = 'free_weight_tbar';
  let loadArmM = 0.44;
  let effortArmM = 0.44;
  let startAngleDeg = -30;
  let endAngleDeg = 60;
  let loadOffsetDeg = 0;
  let armTareKg = 0;
  let pulleyRatio: 1 | 2 = 1;
  let camCurveFactor = 0;

  // --- BICIPITI: differenziazione esplicita per angolo omero/torso e linea cavo ---
  if (pattern === 'isolation_biceps') {
    if (name.includes('bayesian') || name.includes('dietro la schiena')) {
      // Cavo basso dietro la schiena: alta tensione in allungamento, profilo quasi costante
      resistanceType = 'cable_pulley';
      startAngleDeg = -28;
      endAngleDeg = 42;
      loadOffsetDeg = -18;
      camCurveFactor = -0.14;
      pulleyRatio = 1;
    } else if (name.includes('preacher') || name.includes('scott')) {
      if (isMachine) {
        resistanceType = 'variable_cam';
        startAngleDeg = -10;
        endAngleDeg = 82;
        camCurveFactor = -0.22;
        armTareKg = 4;
      } else {
        // Preacher curl libero: avambraccio orizzontale vicino all'estensione -> picco in allungamento, cala quasi a zero in alto
        resistanceType = 'plate_loaded_lever';
        loadArmM = 0.34;
        effortArmM = 0.34;
        startAngleDeg = 12;
        endAngleDeg = 92;
        loadOffsetDeg = -12;
      }
    } else if (name.includes('spider')) {
      // Spider curl: braccio verticale in avanti -> facile in basso, picco in massima chiusura
      resistanceType = 'plate_loaded_lever';
      loadArmM = 0.34;
      effortArmM = 0.34;
      startAngleDeg = -82;
      endAngleDeg = -8;
      loadOffsetDeg = 0;
    } else if (name.includes('incline') || name.includes('inclinata')) {
      // Curl su panca inclinata: omero arretrato -> enfasi allungamento/mid-range
      resistanceType = 'plate_loaded_lever';
      loadArmM = 0.35;
      effortArmM = 0.35;
      startAngleDeg = -35;
      endAngleDeg = 68;
      loadOffsetDeg = 12;
    } else if (isCable) {
      // Curl / Hammer curl al cavo basso frontale
      resistanceType = 'cable_pulley';
      startAngleDeg = -20;
      endAngleDeg = 55;
      camCurveFactor = 0.06;
    } else {
      // Curl in piedi standard: facile in basso, picco a ~90° (metà ROM)
      resistanceType = 'plate_loaded_lever';
      loadArmM = 0.34;
      effortArmM = 0.34;
      startAngleDeg = -78;
      endAngleDeg = 58;
      loadOffsetDeg = 0;
    }
  }
  // --- TRICIPITI ---
  else if (pattern === 'isolation_triceps') {
    if (name.includes('katana') || name.includes('overhead') || name.includes('sopra la testa')) {
      resistanceType = 'cable_pulley';
      startAngleDeg = -32;
      endAngleDeg = 48;
      camCurveFactor = -0.22;
      loadOffsetDeg = -10;
    } else if (name.includes('skull') || name.includes('french')) {
      resistanceType = 'plate_loaded_lever';
      loadArmM = 0.34;
      effortArmM = 0.34;
      startAngleDeg = 8;
      endAngleDeg = 82;
      loadOffsetDeg = -10;
    } else if (isCable || name.includes('pushdown')) {
      resistanceType = 'cable_pulley';
      startAngleDeg = -24;
      endAngleDeg = 28;
      camCurveFactor = 0.08;
    } else {
      resistanceType = 'free_weight_tbar';
      startAngleDeg = -15;
      endAngleDeg = 50;
    }
  }
  // --- SPALLE ---
  else if (pattern === 'isolation_shoulders') {
    if (name.includes('lateral') || name.includes('laterali')) {
      if (isCable) {
        // Cavo basso laterale: alta tensione già nei primi gradi (lengthened)
        resistanceType = 'cable_pulley';
        startAngleDeg = -10;
        endAngleDeg = 70;
        camCurveFactor = -0.18;
      } else if (isMachine) {
        resistanceType = 'variable_cam';
        startAngleDeg = -20;
        endAngleDeg = 60;
        camCurveFactor = 0.04;
        armTareKg = 4;
      } else {
        // Manubri: facili in basso, picco a 90° (shortened)
        resistanceType = 'plate_loaded_lever';
        loadArmM = 0.62;
        effortArmM = 0.62;
        startAngleDeg = -82;
        endAngleDeg = -4;
        loadOffsetDeg = 0;
      }
    } else if (name.includes('rear delt') || name.includes('reverse fly') || name.includes('y-raise')) {
      resistanceType = isCable ? 'cable_pulley' : 'plate_loaded_lever';
      startAngleDeg = -40;
      endAngleDeg = 35;
      camCurveFactor = isCable ? -0.1 : 0;
    } else {
      resistanceType = isCable ? 'cable_pulley' : 'free_weight_tbar';
      startAngleDeg = -25;
      endAngleDeg = 35;
    }
  }
  // --- PETTO ---
  else if (pattern === 'chest_isolation') {
    if (name.includes('pec deck')) {
      resistanceType = 'variable_cam';
      startAngleDeg = -20;
      endAngleDeg = 55;
      camCurveFactor = 0.14;
      armTareKg = 4;
    } else if (isCable) {
      resistanceType = 'cable_pulley';
      startAngleDeg = -24;
      endAngleDeg = 36;
      camCurveFactor = name.includes('low-to-high') ? 0.16 : -0.06;
    } else {
      // Croci manubri: picco in massimo allungamento
      resistanceType = 'plate_loaded_lever';
      startAngleDeg = 0;
      endAngleDeg = 78;
    }
  } else if (pattern === 'horizontal_push' || pattern === 'incline_push' || pattern === 'decline_push') {
    if (isMachine) {
      resistanceType = 'variable_cam';
      loadArmM = 0.44;
      effortArmM = 0.48;
      startAngleDeg = -18;
      endAngleDeg = 52;
      camCurveFactor = name.includes('converg') ? 0.12 : -0.08;
      armTareKg = 5;
    } else {
      resistanceType = 'free_weight_tbar';
      loadArmM = 0.44;
      effortArmM = 0.44;
      startAngleDeg = -15;
      endAngleDeg = 38;
    }
  }
  // --- SCHIENA ---
  else if (pattern === 'vertical_pull') {
    if (isCable) {
      resistanceType = 'cable_pulley';
      pulleyRatio = 2;
      startAngleDeg = 22;
      endAngleDeg = -22;
      camCurveFactor = -0.14;
    } else if (isMachine) {
      resistanceType = 'variable_cam';
      startAngleDeg = -12;
      endAngleDeg = 58;
      camCurveFactor = -0.18;
      armTareKg = 6;
    } else {
      resistanceType = 'free_weight_tbar';
      startAngleDeg = -15;
      endAngleDeg = 45;
    }
  } else if (pattern === 'horizontal_pull') {
    if (name.includes('t-bar') || name.includes('tbar')) {
      resistanceType = 'free_weight_tbar';
      loadArmM = 1.25;
      effortArmM = 1.48;
      startAngleDeg = 18;
      endAngleDeg = 60;
      armTareKg = 10;
    } else if (name.includes('iliac')) {
      resistanceType = 'cable_pulley';
      startAngleDeg = -20;
      endAngleDeg = 30;
      camCurveFactor = -0.15;
    } else if (isCable) {
      resistanceType = 'cable_pulley';
      startAngleDeg = -18;
      endAngleDeg = 18;
      camCurveFactor = 0.0;
    } else if (isMachine) {
      resistanceType = 'plate_loaded_lever';
      loadArmM = 0.42;
      effortArmM = 0.56;
      startAngleDeg = -22;
      endAngleDeg = 44;
      loadOffsetDeg = 18;
      armTareKg = 6.5;
    } else {
      resistanceType = 'free_weight_tbar';
      startAngleDeg = 12;
      endAngleDeg = 55;
    }
  }
  // --- GAMBE ---
  else if (pattern === 'squat') {
    if (name.includes('pendulum')) {
      resistanceType = 'variable_cam';
      startAngleDeg = -10;
      endAngleDeg = 55;
      camCurveFactor = -0.12;
      armTareKg = 15;
    } else if (name.includes('hack')) {
      resistanceType = 'plate_loaded_lever';
      loadArmM = 0.45;
      effortArmM = 0.62;
      startAngleDeg = -8;
      endAngleDeg = 35;
      loadOffsetDeg = 40;
      armTareKg = 18;
    } else {
      resistanceType = 'free_weight_tbar';
      loadArmM = 0.48;
      effortArmM = 0.5;
      startAngleDeg = -22;
      endAngleDeg = 40;
    }
  } else if (isCable) {
    resistanceType = 'cable_pulley';
    startAngleDeg = -18;
    endAngleDeg = 22;
  } else if (isMachine) {
    resistanceType = 'variable_cam';
    startAngleDeg = -15;
    endAngleDeg = 52;
    camCurveFactor = -0.06;
    armTareKg = 5;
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
    loadOffsetDeg,
    armTareKg,
    pulleyRatio,
    camCurveFactor,
    concentricTimeSec: 1.5,
    defaultReps: 10,
    notes: '',
    createdAt: new Date().toISOString(),
  };
}
