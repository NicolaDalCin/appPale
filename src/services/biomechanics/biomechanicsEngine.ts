import type {
  BiomechanicsProfile,
  CurveProfileShape,
  FitnessGoal,
  ForceCurveAnalysis,
  ForceCurvePoint,
  LoadConversionResult,
  ResistanceType,
} from '../../types/models';

export const GRAVITY_MS2 = 9.80665;
const DEFAULT_SAMPLES = 60;

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function roundToStep(val: number, step: number): number {
  if (step <= 0) return val;
  return Math.round(val / step) * step;
}

export function getResistanceTypeLabel(type: ResistanceType): string {
  switch (type) {
    case 'plate_loaded_lever':
      return 'Leva a perno singolo';
    case 'variable_cam':
      return 'Camma variabile';
    case 'cable_pulley':
      return 'Cavo / Carrucola';
    case 'free_weight_tbar':
      return 'Peso libero / T-Bar';
  }
}

/**
 * Calcola la forza resistente effettiva percepita all'impugnatura (N) a una data frazione del ROM.
 * Formula base richiesta:
 *   F(theta) = (m * g * L_load * cos(theta_load(theta))) / L_effort
 */
function computeInstantForceN(
  profile: BiomechanicsProfile,
  effectiveMassKg: number,
  angleDeg: number,
  progress01: number
): number {
  const loadArm = Math.max(0.05, profile.loadArmM);
  const effortArm = Math.max(0.05, profile.effortArmM);
  const thetaLoadRad = degToRad(angleDeg + profile.loadOffsetDeg);
  const baseWeightN = effectiveMassKg * GRAVITY_MS2;

  switch (profile.resistanceType) {
    case 'plate_loaded_lever': {
      // Leva rigida caricata a dischi: F(theta) = m*g*L_load*cos(theta_load) / L_effort
      const leverFactor = (loadArm * Math.cos(thetaLoadRad)) / effortArm;
      return Math.max(0.05 * baseWeightN, Math.abs(baseWeightN * leverFactor));
    }
    case 'free_weight_tbar': {
      // T-Bar / bilanciere incernierato a terra: tipicamente L_load <= L_effort
      const tbarRatio = loadArm / effortArm;
      const cosComponent = Math.max(0.2, Math.abs(Math.cos(thetaLoadRad)));
      return baseWeightN * tbarRatio * cosComponent;
    }
    case 'variable_cam': {
      // Camma variabile: modula il braccio effettivo lungo il ROM
      // camCurveFactor > 0 -> curva ascendente (piu pesante in contrazione)
      // camCurveFactor < 0 -> curva discendente (piu pesante in allungamento)
      const ratio = loadArm / effortArm;
      const camMod = 1 + profile.camCurveFactor * (progress01 * 2 - 1);
      // Piccola componente parabolica fisiologica di camma
      const bellComponent = 1 + 0.08 * Math.sin(progress01 * Math.PI);
      return Math.max(0.1 * baseWeightN, baseWeightN * ratio * camMod * bellComponent);
    }
    case 'cable_pulley': {
      // Cavo/carrucola: modella sia il rapporto carrucole (1:1 o 1:2) sia la linea di trazione
      // rispetto al segmento lungo il ROM tramite camCurveFactor (-0.35 lengthened, +0.35 shortened, 0 costante)
      // e loadOffsetDeg (altezza carrucola/angolo partenza)
      const pulleyDivisor = profile.pulleyRatio === 2 ? 2 : 1;
      const lineAngleDeg = clamp(angleDeg + profile.loadOffsetDeg * 0.5, -75, 75);
      const alignmentFactor = Math.max(0.55, Math.abs(Math.cos(degToRad(lineAngleDeg * 0.42))));
      const cableSlope = 1 + profile.camCurveFactor * (progress01 * 2 - 1);
      const armFactor = clamp(loadArm / effortArm, 0.5, 1.5);
      return Math.max(
        0.12 * baseWeightN,
        (baseWeightN / pulleyDivisor) * alignmentFactor * cableSlope * armFactor
      );
    }
  }
}

function classifyCurveShape(points: ForceCurvePoint[]): CurveProfileShape {
  if (points.length < 5) return 'flat';
  const startForce = points[0].forceN;
  const endForce = points[points.length - 1].forceN;
  const midForce = points[Math.floor(points.length / 2)].forceN;
  const peakForce = Math.max(...points.map((p) => p.forceN));
  const minForce = Math.min(...points.map((p) => p.forceN));

  if (peakForce <= 0) return 'flat';
  const variation = (peakForce - minForce) / peakForce;
  if (variation < 0.08) return 'flat';

  const edgeMax = Math.max(startForce, endForce);
  if (midForce > edgeMax * 1.07) {
    return 'bell';
  }
  if (endForce > startForce * 1.1) {
    return 'ascending';
  }
  if (startForce > endForce * 1.1) {
    return 'descending';
  }
  return 'bell';
}

export type ForceProfileBias = 'lengthened' | 'mid_range' | 'shortened' | 'constant';

export function getForceProfileBias(
  analysis: Pick<ForceCurveAnalysis, 'points' | 'peakProgressPct' | 'peakForceN' | 'minForceN'>
): ForceProfileBias {
  if (analysis.peakForceN <= 0) return 'constant';
  const variation = (analysis.peakForceN - analysis.minForceN) / analysis.peakForceN;
  if (variation < 0.14) return 'constant';
  if (analysis.peakProgressPct <= 30) return 'lengthened';
  if (analysis.peakProgressPct >= 70) return 'shortened';
  return 'mid_range';
}

export function getForceProfileBiasLabel(bias: ForceProfileBias): string {
  switch (bias) {
    case 'lengthened':
      return 'Lengthened (Allungamento)';
    case 'mid_range':
      return 'Mid-Range (Metà ROM)';
    case 'shortened':
      return 'Shortened (Chiusura)';
    case 'constant':
      return 'Costante (Cavo)';
  }
}

/**
 * Etichetta compatta che distingue la curva di forza dallo stretch anatomico
 * (es. "Costante / Stretch spalla" per il Bayesian Curl invece di un generico "Lengthened").
 */
export function getProfileCurveAndStretchBadge(
  profile: BiomechanicsProfile,
  analysis: ForceCurveAnalysis
): string {
  const n = `${profile.name} ${profile.exerciseName}`.toLowerCase();
  if (n.includes('bayesian') || n.includes('dietro la schiena')) {
    return 'Costante / Stretch spalla';
  }
  if ((n.includes('incline') || n.includes('inclinata')) && n.includes('curl')) {
    return 'Mid-Range / Stretch spalla';
  }
  if (n.includes('preacher') || n.includes('scott')) {
    return 'Picco in allungamento';
  }
  if (n.includes('spider') && n.includes('curl')) {
    return 'Picco in chiusura';
  }
  if (n.includes('katana') || n.includes('overhead') || n.includes('sopra la testa')) {
    return 'Cavo / Stretch capo lungo';
  }
  if (n.includes('skull') || n.includes('french')) {
    return 'Picco in allungamento';
  }
  if ((n.includes('lateral') || n.includes('laterali')) && profile.resistanceType === 'cable_pulley') {
    return 'Tensione iniziale (Cavo)';
  }
  if ((n.includes('lateral') || n.includes('laterali')) && profile.resistanceType === 'plate_loaded_lever') {
    return 'Picco in chiusura (90°)';
  }
  if (n.includes('pec deck')) {
    return 'Camma / Picco in chiusura';
  }
  if (n.includes('croci') || n.includes('fly')) {
    if (profile.resistanceType === 'cable_pulley') return 'Tensione costante (Cavo)';
    return 'Picco in allungamento';
  }
  return getForceProfileBiasLabel(getForceProfileBias(analysis));
}

export type HypertrophyVerdictType =
  | 'alternate'
  | 'slightly_better_source'
  | 'slightly_better_target'
  | 'equivalent';

export function getFitnessGoalLabelIt(goal: FitnessGoal): string {
  switch (goal) {
    case 'hypertrophy':
      return 'Ipertrofia';
    case 'aesthetics':
      return 'Estetica / V-Taper';
    case 'strength':
      return 'Forza massima';
    case 'recomp':
      return 'Ricomposizione';
    case 'longevity':
      return 'Salute & Longevità';
  }
}

export interface HypertrophyComparisonAdvice {
  verdictType: HypertrophyVerdictType;
  badgeLabel: string;
  sourceStrength: string;
  targetStrength: string;
  goal: FitnessGoal;
  sourceScore: number;
  targetScore: number;
}

function evaluateHypertrophyTraits(
  profile: BiomechanicsProfile,
  analysis10: ForceCurveAnalysis
): {
  curveBias: ForceProfileBias;
  hasStretchAdvantage: boolean;
  stabilityScore: number;
  lengthenedScore: number;
  strengthText: string;
} {
  const n = `${profile.name} ${profile.exerciseName}`.toLowerCase();
  const curveBias = getForceProfileBias(analysis10);

  const isBayesian = n.includes('bayesian') || n.includes('dietro la schiena');
  const isInclineCurl = (n.includes('incline') || n.includes('inclinata')) && n.includes('curl');
  const isPreacher = n.includes('preacher') || n.includes('scott');
  const isSpider = n.includes('spider') && n.includes('curl');
  const isOverheadTriceps =
    n.includes('katana') || n.includes('overhead') || n.includes('sopra la testa');
  const isSkull = n.includes('skull') || n.includes('french');
  const isLateral = n.includes('lateral') || n.includes('laterali');
  const isCable = profile.resistanceType === 'cable_pulley';
  const isMachineOrCam =
    profile.resistanceType === 'variable_cam' ||
    /\b(machine|macchina|chest-?supported|smith|multipower|pec deck|hack squat|pendulum|leg press)\b/.test(
      n
    );

  const hasStretchAdvantage =
    isBayesian ||
    isInclineCurl ||
    isOverheadTriceps ||
    n.includes('rdl') ||
    n.includes('romanian') ||
    n.includes('pendulum') ||
    n.includes('hack squat') ||
    n.includes('iliac');

  let stabilityScore = 1;
  if (isMachineOrCam || isPreacher || isSpider) {
    stabilityScore = 3;
  } else if (isCable) {
    stabilityScore = 2;
  }

  let lengthenedScore = 1.5;
  if (curveBias === 'lengthened' || hasStretchAdvantage) {
    lengthenedScore = 3;
  } else if (curveBias === 'constant') {
    lengthenedScore = 2;
  } else if (curveBias === 'shortened') {
    lengthenedScore = 1;
  }

  let strengthText = 'Tensione uniforme lungo tutto il ROM';
  if (isBayesian) {
    strengthText = 'Tensione costante e maggiore stretch del capo lungo';
  } else if (isInclineCurl) {
    strengthText = 'Stretch del capo lungo grazie alla spalla estesa';
  } else if (isPreacher) {
    strengthText = 'Massima stabilità e picco di tensione iniziale';
  } else if (isSpider) {
    strengthText = 'Focus sulla contrazione di picco in chiusura';
  } else if (isOverheadTriceps) {
    strengthText = 'Massimo allungamento del capo lungo con tensione continua';
  } else if (isSkull) {
    strengthText = 'Forte sovraccarico meccanico in allungamento';
  } else if (isLateral && isCable) {
    strengthText = 'Alta tensione già nei primi gradi di abduzione';
  } else if (isLateral && !isMachineOrCam) {
    strengthText = 'Massimo stimolo di picco a 90° in chiusura';
  } else if (n.includes('pec deck')) {
    strengthText = 'Alta stabilità e tensione sostenuta in chiusura';
  } else if (isMachineOrCam) {
    strengthText = 'Massima stabilità per spingere vicino al cedimento';
  } else if (isCable) {
    strengthText = 'Tensione continua e fluida su tutto il ROM';
  } else if (profile.resistanceType === 'free_weight_tbar') {
    strengthText = 'Alto reclutamento stabilizzatori e progressione libera';
  } else if (curveBias === 'lengthened') {
    strengthText = 'Picco di tensione nella fase di allungamento';
  } else if (curveBias === 'shortened') {
    strengthText = 'Massima tensione nella fase di contrazione';
  }

  return { curveBias, hasStretchAdvantage, stabilityScore, lengthenedScore, strengthText };
}

/**
 * Punteggio numerico 1.0–10.0 per un esercizio in base all'obiettivo scelto
 * (es. Ipertrofia/Estetica premiano tensione continua, stretch e stabilità;
 * Forza massima premia sovraccarico libero e progressione assiale).
 */
export function scoreExerciseForGoal(
  profile: BiomechanicsProfile,
  analysis10: ForceCurveAnalysis,
  goal: FitnessGoal = 'hypertrophy'
): number {
  const traits = evaluateHypertrophyTraits(profile, analysis10);
  const n = `${profile.name} ${profile.exerciseName}`.toLowerCase();
  const isFreeCompound =
    profile.resistanceType === 'free_weight_tbar' &&
    /\b(bench|panca|squat|deadlift|stacco|rdl|romanian|overhead|military|pull-?up|chin-?up|trazioni|t-?bar)\b/.test(
      n
    );
  const isBayesian = n.includes('bayesian') || n.includes('dietro la schiena');
  const isPreacherMachine =
    (n.includes('preacher') || n.includes('scott')) &&
    (profile.resistanceType === 'variable_cam' || n.includes('machine') || n.includes('macchina'));
  const isPreacher = n.includes('preacher') || n.includes('scott');
  const isCable = profile.resistanceType === 'cable_pulley';
  const isStandingBarbellCurl =
    n.includes('curl') && !isBayesian && !isPreacher && !n.includes('spider') && !n.includes('incline') && !isCable;

  let score = 6.5;

  if (goal === 'hypertrophy' || goal === 'aesthetics') {
    score = 5.4 + traits.stabilityScore * 0.65 + traits.lengthenedScore * 0.85;
    if (isBayesian) score = 9.1;
    else if (isPreacherMachine) score = 9.0;
    else if (isPreacher) score = 8.6;
    else if (isStandingBarbellCurl) score = 7.2;
    else if (goal === 'aesthetics' && /\b(lateral|laterali|rear delt|incline|inclinata|pulldown)\b/.test(n)) {
      score += 0.6;
    }
  } else if (goal === 'strength') {
    score = 5.5 + (isFreeCompound ? 3.2 : 0) + (traits.stabilityScore >= 3 ? 1.0 : 0.4);
    if (profile.resistanceType === 'cable_pulley') score -= 0.7;
    if (isBayesian) score = 6.2;
    if (isStandingBarbellCurl) score = 7.4;
  } else if (goal === 'recomp') {
    score = 5.8 + traits.stabilityScore * 0.5 + (isFreeCompound ? 1.6 : 0.6) + traits.lengthenedScore * 0.4;
  } else {
    // longevity
    score = 5.8 + traits.stabilityScore * 0.85 + (isCable ? 0.9 : 0) + (traits.curveBias === 'constant' ? 0.5 : 0);
    if (isFreeCompound && /\b(deadlift|stacco|squat|behind the neck)\b/.test(n)) score -= 0.5;
  }

  return roundTo(clamp(score, 1.0, 10.0), 1);
}

/**
 * Genera una raccomandazione compatta orientata all'ipertrofia confrontando
 * profilo della curva di forza, stretch anatomico e stabilità tra A e B,
 * più i punteggi numerici 1.0–10.0 adattati all'obiettivo utente.
 */
export function compareHypertrophyProfiles(
  sourceProfile: BiomechanicsProfile,
  source10: ForceCurveAnalysis,
  targetProfile: BiomechanicsProfile,
  target10: ForceCurveAnalysis,
  goal: FitnessGoal = 'hypertrophy'
): HypertrophyComparisonAdvice {
  const a = evaluateHypertrophyTraits(sourceProfile, source10);
  const b = evaluateHypertrophyTraits(targetProfile, target10);
  const sourceScore = scoreExerciseForGoal(sourceProfile, source10, goal);
  const targetScore = scoreExerciseForGoal(targetProfile, target10, goal);

  const isComplementary =
    a.curveBias !== b.curveBias || a.hasStretchAdvantage !== b.hasStretchAdvantage;

  if (isComplementary) {
    return {
      verdictType: 'alternate',
      badgeLabel: 'Alterna A & B',
      sourceStrength: a.strengthText,
      targetStrength: b.strengthText,
      goal,
      sourceScore,
      targetScore,
    };
  }

  const scoreA = a.stabilityScore * 0.55 + a.lengthenedScore * 0.45;
  const scoreB = b.stabilityScore * 0.55 + b.lengthenedScore * 0.45;

  if (Math.abs(scoreA - scoreB) >= 0.45) {
    const winnerIsA = scoreA > scoreB;
    const winnerName = winnerIsA ? sourceProfile.name : targetProfile.name;
    return {
      verdictType: winnerIsA ? 'slightly_better_source' : 'slightly_better_target',
      badgeLabel: `Leggermente superiore: ${winnerName}`,
      sourceStrength: a.strengthText,
      targetStrength: b.strengthText,
      goal,
      sourceScore,
      targetScore,
    };
  }

  return {
    verdictType: 'equivalent',
    badgeLabel: 'Equivalenti',
    sourceStrength: a.strengthText,
    targetStrength: b.strengthText,
    goal,
    sourceScore,
    targetScore,
  };
}

export function getCurveShapeLabel(shape: CurveProfileShape): string {
  switch (shape) {
    case 'ascending':
      return 'Ascendente (picco in contrazione)';
    case 'descending':
      return 'Discendente (picco in allungamento)';
    case 'bell':
      return 'A campana (picco a metà ROM)';
    case 'flat':
      return 'Costante (tensione uniforme)';
  }
}

/**
 * Analisi completa della curva di forza, lavoro meccanico (J) e potenza (W).
 * Per default normalizza per 10 kg nominali (`includeTare = false` per confronto puro per 10 kg).
 */
export function analyzeForceCurve(
  profile: BiomechanicsProfile,
  nominalLoadKg = 10,
  options?: {
    samples?: number;
    includeTare?: boolean;
    concentricTimeSec?: number;
    reps?: number;
  }
): ForceCurveAnalysis {
  const samples = options?.samples ?? DEFAULT_SAMPLES;
  const includeTare = options?.includeTare ?? false;
  const concentricTimeSec = Math.max(0.4, options?.concentricTimeSec ?? profile.concentricTimeSec ?? 1.5);
  const reps = Math.max(1, options?.reps ?? profile.defaultReps ?? 10);

  const effectiveMassKg = Math.max(0.1, nominalLoadKg + (includeTare ? profile.armTareKg : 0));
  const effortArm = Math.max(0.05, profile.effortArmM);
  const deltaAngleDeg = profile.endAngleDeg - profile.startAngleDeg;
  const absDeltaAngleRad = Math.max(degToRad(10), Math.abs(degToRad(deltaAngleDeg)));

  // Per carrucola 1:2 la corsa del cavo all'impugnatura e raddoppiata rispetto alla corsa pacco pesi
  const travelMultiplier = profile.resistanceType === 'cable_pulley' && profile.pulleyRatio === 2 ? 1.35 : 1;
  const romMeters = effortArm * absDeltaAngleRad * travelMultiplier;
  const ds = romMeters / samples;

  const points: ForceCurvePoint[] = [];

  for (let i = 0; i <= samples; i++) {
    const progress01 = i / samples;
    const angleDeg = profile.startAngleDeg + deltaAngleDeg * progress01;
    const forceN = computeInstantForceN(profile, effectiveMassKg, angleDeg, progress01);
    const forceKgEq = forceN / GRAVITY_MS2;

    // Profilo di velocita concentrico sinusoidale normalizzato: integrale medio = romMeters / T
    const avgVelocity = romMeters / concentricTimeSec;
    const vInstant = avgVelocity * (Math.PI / 2) * Math.sin(progress01 * Math.PI);
    const powerW = forceN * vInstant;

    points.push({
      progressPct: roundTo(progress01 * 100, 1),
      angleDeg: roundTo(angleDeg, 1),
      displacementM: roundTo(progress01 * romMeters, 3),
      forceN: roundTo(forceN, 2),
      forceKgEq: roundTo(forceKgEq, 2),
      powerW: roundTo(powerW, 2),
    });
  }

  // Integrazione trapezoidale W = ∫ F(s) ds
  let workPerRepJ = 0;
  for (let i = 1; i < points.length; i++) {
    workPerRepJ += 0.5 * (points[i - 1].forceN + points[i].forceN) * ds;
  }

  let peakPoint = points[0];
  let minPoint = points[0];
  let sumForceN = 0;
  let peakPowerW = 0;

  for (const pt of points) {
    sumForceN += pt.forceN;
    if (pt.forceN > peakPoint.forceN) peakPoint = pt;
    if (pt.forceN < minPoint.forceN) minPoint = pt;
    if (pt.powerW > peakPowerW) peakPowerW = pt.powerW;
  }

  const avgForceN = sumForceN / points.length;
  const avgPowerW = workPerRepJ / concentricTimeSec;
  const totalSetEnergyJ = workPerRepJ * reps;

  return {
    nominalLoadKg: roundTo(nominalLoadKg, 1),
    effectiveMassKg: roundTo(effectiveMassKg, 2),
    points,
    avgForceN: roundTo(avgForceN, 1),
    peakForceN: roundTo(peakPoint.forceN, 1),
    minForceN: roundTo(minPoint.forceN, 1),
    avgForceKgEq: roundTo(avgForceN / GRAVITY_MS2, 2),
    peakForceKgEq: roundTo(peakPoint.forceN / GRAVITY_MS2, 2),
    minForceKgEq: roundTo(minPoint.forceN / GRAVITY_MS2, 2),
    peakProgressPct: peakPoint.progressPct,
    minProgressPct: minPoint.progressPct,
    romMeters: roundTo(romMeters, 2),
    workPerRepJ: roundTo(workPerRepJ, 1),
    avgPowerW: roundTo(avgPowerW, 1),
    peakPowerW: roundTo(peakPowerW, 1),
    totalSetEnergyJ: roundTo(totalSetEnergyJ, 0),
    reps,
    concentricTimeSec,
    shape: classifyCurveShape(points),
  };
}

/**
 * Confronta due profili biomeccanici e calcola il carico equivalente sul sostituto
 * sia per uguagliare il Lavoro Totale (W) sia per uguagliare la Forza di Picco (F_peak).
 */
export function compareAndConvertLoad(
  sourceProfile: BiomechanicsProfile,
  sourceLoadKg: number,
  targetProfile: BiomechanicsProfile
): LoadConversionResult {
  const safeSourceLoad = Math.max(0.5, sourceLoadKg);

  const sourceAnalysis = analyzeForceCurve(sourceProfile, safeSourceLoad, {
    includeTare: true,
  });

  const targetNormalized10 = analyzeForceCurve(targetProfile, 10, {
    includeTare: false,
  });

  // Poiche il modello e lineare nella massa effettiva (load + tare), possiamo scalare esattamente
  const targetWorkPerKg = Math.max(0.01, targetNormalized10.workPerRepJ / 10);
  const targetPeakPerKg = Math.max(0.01, targetNormalized10.peakForceN / 10);

  const requiredTargetEffectiveByWork = sourceAnalysis.workPerRepJ / targetWorkPerKg;
  const requiredTargetEffectiveByPeak = sourceAnalysis.peakForceN / targetPeakPerKg;

  const equivalentLoadByWorkKg = Math.max(
    0,
    roundToStep(requiredTargetEffectiveByWork - targetProfile.armTareKg, 0.5)
  );
  const equivalentLoadByPeakKg = Math.max(
    0,
    roundToStep(requiredTargetEffectiveByPeak - targetProfile.armTareKg, 0.5)
  );

  // Consigliato: media pesata 65% lavoro meccanico + 35% picco di forza
  const recommendedRaw = equivalentLoadByWorkKg * 0.65 + equivalentLoadByPeakKg * 0.35;
  const recommendedLoadKg = Math.max(0, roundToStep(recommendedRaw, 0.5));
  const recommendedRounded25Kg = Math.max(0, roundToStep(recommendedRaw, 2.5));

  const targetMatchedWorkAnalysis = analyzeForceCurve(targetProfile, equivalentLoadByWorkKg, {
    includeTare: true,
  });
  const targetMatchedPeakAnalysis = analyzeForceCurve(targetProfile, equivalentLoadByPeakKg, {
    includeTare: true,
  });

  const profileDifferenceNote = buildDifferenceNote(sourceAnalysis, targetMatchedWorkAnalysis, sourceProfile, targetProfile);

  return {
    sourceProfile,
    targetProfile,
    sourceLoadKg: safeSourceLoad,
    sourceAnalysis,
    targetNormalized10,
    equivalentLoadByWorkKg,
    equivalentLoadByPeakKg,
    recommendedLoadKg,
    recommendedRounded25Kg,
    targetMatchedWorkAnalysis,
    targetMatchedPeakAnalysis,
    profileDifferenceNote,
  };
}

function buildDifferenceNote(
  source: ForceCurveAnalysis,
  target: ForceCurveAnalysis,
  sourceProfile: BiomechanicsProfile,
  targetProfile: BiomechanicsProfile
): string {
  const parts: string[] = [];

  if (source.shape === target.shape) {
    parts.push(
      `Profilo simile (${getCurveShapeLabel(source.shape).toLowerCase()}): la sostituzione mantiene stimolo meccanico molto vicino.`
    );
  } else {
    parts.push(
      `${sourceProfile.name} ha una curva ${shapeShort(source.shape)} (picco al ${Math.round(source.peakProgressPct)}% ROM), mentre ${targetProfile.name} e ${shapeShort(target.shape)} (picco al ${Math.round(target.peakProgressPct)}% ROM).`
    );
  }

  const peakDiffPct = Math.round(((target.peakForceN - source.peakForceN) / Math.max(1, source.peakForceN)) * 100);
  if (Math.abs(peakDiffPct) >= 8) {
    if (peakDiffPct > 0) {
      parts.push(
        `A parita di lavoro (W), il sostituto genera un picco superiore del +${peakDiffPct}%: controlla la fase piu impegnativa.`
      );
    } else {
      parts.push(
        `A parita di lavoro (W), il picco sul sostituto e inferiore del ${peakDiffPct}%: tensione piu distribuita nel ROM.`
      );
    }
  }

  const romDiffM = target.romMeters - source.romMeters;
  if (Math.abs(romDiffM) >= 0.08) {
    parts.push(
      `Corsa impugnatura stimata: ${source.romMeters.toFixed(2)} m vs ${target.romMeters.toFixed(2)} m.`
    );
  }

  return parts.join(' ');
}

function shapeShort(shape: CurveProfileShape): string {
  switch (shape) {
    case 'ascending':
      return 'ascendente';
    case 'descending':
      return 'discendente';
    case 'bell':
      return 'a campana';
    case 'flat':
      return 'uniforme';
  }
}
