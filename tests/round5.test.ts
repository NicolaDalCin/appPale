import assert from 'node:assert/strict';
import test from 'node:test';
import { deduplicateNoteSegments } from '../src/utils/text.ts';
import {
  inferMuscleAndEquipmentFromName,
  mapRawMuscleToGroup,
  mapRawMuscleToRadarAxis,
} from '../src/utils/muscles.ts';
import {
  computeExerciseDeltaSummary,
  computeMuscleProgression,
  detectPerformanceAnomaly,
  type ExerciseSessionLog,
  type HistoricalSetEntry,
} from '../src/services/analytics/progressionEngine.ts';
import {
  analyzeForceCurve,
  scoreExerciseForGoal,
} from '../src/services/biomechanics/biomechanicsEngine.ts';
import { buildDefaultProfileForExercise } from '../src/utils/movementPattern.ts';
import { estimateBodyComposition } from '../src/utils/bodyComposition.ts';
import { generateCoachInsights } from '../src/services/analytics/coachEngine.ts';
import type { UserProfile } from '../src/types/models.ts';

test('deduplicateNoteSegments removes duplicate pipe-separated notes preserving order', () => {
  const input =
    'Cambiando la presa sono aumentate le reps | Ottima serie | cambiando la presa sono aumentate le reps |  ';
  assert.equal(
    deduplicateNoteSegments(input),
    'Cambiando la presa sono aumentate le reps | Ottima serie'
  );
});

test('Rematore T Bar con Petto Appoggiato maps to lats/back, never chest, and Core/Calves are separate', () => {
  assert.equal(
    inferMuscleAndEquipmentFromName('Rematore T Bar con Petto Appoggiato').muscle,
    'lats'
  );
  assert.equal(
    inferMuscleAndEquipmentFromName('Chest-Supported T-Bar Row').muscle,
    'lats'
  );
  assert.equal(mapRawMuscleToGroup('abdominals'), 'core');
  assert.equal(mapRawMuscleToGroup('lower back'), 'core');
  assert.equal(mapRawMuscleToGroup('calves'), 'calves');
  assert.equal(mapRawMuscleToRadarAxis('abdominals'), 'core');
  assert.equal(mapRawMuscleToRadarAxis('calves'), 'calves');
  assert.notEqual(mapRawMuscleToGroup('abdominals'), mapRawMuscleToGroup('calves'));
});

test('weighted computeMuscleProgression weights high-session compound over 3 fly variants', () => {
  const now = new Date('2026-12-28T12:00:00Z');
  const lookup = new Map([
    ['bench', { name: 'Panca Inclinata Bilanciere', primaryMuscles: ['chest'], mechanic: 'compound', force: 'push' }],
    ['fly1', { name: 'Croci ai Cavi', primaryMuscles: ['chest'], mechanic: 'isolation', force: 'push' }],
    ['fly2', { name: 'Croci Macchina', primaryMuscles: ['chest'], mechanic: 'isolation', force: 'push' }],
    ['fly3', { name: 'Croci Manubrio', primaryMuscles: ['chest'], mechanic: 'isolation', force: 'push' }],
  ]);

  const sets: HistoricalSetEntry[] = [];
  // Bench: 20 sedute recenti (+10%)
  for (let i = 0; i < 20; i++) {
    const day = 1 + Math.floor(i * 1.2);
    const d = `2026-12-${String(Math.min(27, day)).padStart(2, '0')}T10:00:00Z`;
    sets.push({
      setId: `b_${i}`,
      sessionId: `sb_${i}`,
      sessionName: 'Push',
      sessionDate: d,
      gymName: 'McFIT',
      exerciseId: 'bench',
      exerciseName: 'Panca Inclinata Bilanciere',
      setNumber: 1,
      weightKg: 80 + i * 0.5,
      reps: 1,
      rpe: 8,
      isFailure: false,
    });
  }
  // 3 fly variants with only 2 sessions each (0% gain)
  for (const id of ['fly1', 'fly2', 'fly3']) {
    for (let j = 0; j < 2; j++) {
      sets.push({
        setId: `${id}_${j}`,
        sessionId: `s_${id}_${j}`,
        sessionName: 'Push',
        sessionDate: j === 0 ? '2026-12-05T10:00:00Z' : '2026-12-20T10:00:00Z',
        gymName: 'McFIT',
        exerciseId: id,
        exerciseName: id,
        setNumber: 1,
        weightKg: 20,
        reps: 1,
        rpe: 8,
        isFailure: false,
      });
    }
  }

  const res = computeMuscleProgression(sets, lookup, 1, now);
  assert.equal(res.length, 1);
  const benchItem = res[0].exerciseBreakdown.find((e) => e.exerciseId === 'bench')!;
  const flySumWeight = res[0].exerciseBreakdown
    .filter((e) => e.exerciseId.startsWith('fly'))
    .reduce((acc, e) => acc + e.weightPct, 0);
  assert.ok(benchItem.weightPct > flySumWeight, `Bench (${benchItem.weightPct}%) should dominate 3 fly variants (${flySumWeight}%)`);
});

test('computeExerciseDeltaSummary ignores excluded sessions and respects gymName', () => {
  const mkSess = (id: string, gym: string, e1: number, excluded = false): ExerciseSessionLog => ({
    sessionId: id,
    sessionName: 'Test',
    dateKey: '2026-12-01',
    gymName: gym,
    excludeFrom1RM: excluded,
    maxWeightKg: e1,
    totalVolumeKg: e1 * 5,
    bestSetVolumeKg: e1 * 5,
    bestE1RM: e1,
    movingAvgE1RM: e1,
    movingAvgWeightKg: e1,
    movingAvgVolumeKg: e1 * 5,
    sets: [],
  });
  const list = [
    mkSess('1', 'McFIT', 100),
    mkSess('2', 'McFIT', 40, true), // excluded outlier
    mkSess('3', 'FitUp', 60), // other gym
    mkSess('4', 'McFIT', 110),
  ];
  const summary = computeExerciseDeltaSummary(list, 'McFIT');
  assert.ok(summary != null);
  assert.equal(summary.sessionsCount, 2);
  assert.equal(summary.deltaPct, 5); // avg(100,110)=105 vs 100 -> +5%
});

test('scoreExerciseForGoal returns goal-aware 1.0-10.0 scores', () => {
  const mk = (id: string, name: string, eq: string) => ({
    id,
    name,
    force: 'pull',
    level: 'intermediate',
    mechanic: 'isolation',
    equipment: eq,
    primaryMuscles: ['biceps'],
    secondaryMuscles: [],
    instructions: [],
    category: 'strength',
    images: [],
    isCustom: false,
  });
  const bay = buildDefaultProfileForExercise(mk('b', 'Bayesian Cable Curl', 'cable'));
  const preMac = buildDefaultProfileForExercise(mk('p', 'Preacher Curl Machine', 'machine'));
  const stand = buildDefaultProfileForExercise(mk('s', 'Barbell Curl', 'barbell'));
  const bay10 = analyzeForceCurve(bay, 10);
  const pre10 = analyzeForceCurve(preMac, 10);
  const st10 = analyzeForceCurve(stand, 10);

  assert.equal(scoreExerciseForGoal(bay, bay10, 'hypertrophy'), 9.1);
  assert.equal(scoreExerciseForGoal(preMac, pre10, 'hypertrophy'), 9.0);
  assert.equal(scoreExerciseForGoal(stand, st10, 'hypertrophy'), 7.2);
  assert.ok(scoreExerciseForGoal(stand, st10, 'strength') > scoreExerciseForGoal(bay, bay10, 'strength'));
});

test('estimateBodyComposition computes U.S. Navy BF%, FFM, and FFMI for male and female', () => {
  const male = estimateBodyComposition({
    sex: 'male',
    heightCm: 178,
    weightKg: 78,
    neckCm: 38,
    waistCm: 82,
  });
  assert.ok(male != null && male.bfPct > 5 && male.bfPct < 30);
  assert.ok(male.leanMassKg != null && male.ffmi != null);

  const female = estimateBodyComposition({
    sex: 'female',
    heightCm: 165,
    weightKg: 60,
    neckCm: 32,
    waistCm: 68,
    hipsCm: 95,
  });
  assert.ok(female != null && female.bfPct > 10 && female.bfPct < 40);
  assert.ok(female.leanMassKg != null);
});

test('detectPerformanceAnomaly triggers on <= -30% and >= +30%, ignores mild variation and other gyms', () => {
  const hist: HistoricalSetEntry[] = [
    { setId: '1', sessionId: 's1', sessionName: 'A', sessionDate: '2026-12-01', gymName: 'McFIT', exerciseId: 'ex', exerciseName: 'Bench', setNumber: 1, weightKg: 100, reps: 1, rpe: 8, isFailure: false },
    { setId: '2', sessionId: 's2', sessionName: 'B', sessionDate: '2026-12-08', gymName: 'McFIT', exerciseId: 'ex', exerciseName: 'Bench', setNumber: 1, weightKg: 100, reps: 1, rpe: 8, isFailure: false },
    { setId: '3', sessionId: 's3', sessionName: 'C', sessionDate: '2026-12-15', gymName: 'McFIT', exerciseId: 'ex', exerciseName: 'Bench', setNumber: 1, weightKg: 100, reps: 1, rpe: 8, isFailure: false },
  ];

  assert.equal(detectPerformanceAnomaly({ exerciseId: 'ex', exerciseName: 'Bench', currentE1RM: 90, gymName: 'McFIT' }, hist), null);
  assert.equal(detectPerformanceAnomaly({ exerciseId: 'ex', exerciseName: 'Bench', currentE1RM: 50, gymName: 'FitUp' }, hist), null);
  const drop = detectPerformanceAnomaly({ exerciseId: 'ex', exerciseName: 'Bench', currentE1RM: 65, gymName: 'McFIT' }, hist);
  assert.ok(drop != null && drop.direction === 'drop');
  const spike = detectPerformanceAnomaly({ exerciseId: 'ex', exerciseName: 'Bench', currentE1RM: 135, gymName: 'McFIT' }, hist);
  assert.ok(spike != null && spike.direction === 'spike');
});

test('generateCoachInsights produces nutrition, proportions and plateau insights', () => {
  const profile: UserProfile = {
    id: 'local_user',
    displayName: 'Nicola',
    username: 'nicola',
    friendCode: 'IRON-1234',
    defaultGymName: 'McFIT',
    fitnessGoal: 'hypertrophy',
    sex: 'male',
    heightCm: 178,
    goals: { calories: 2700, proteinG: 160, carbsG: 320, fatG: 80 },
    privacy: { shareWorkouts: false, shareNutrition: false, shareProgressPhotos: false },
    createdAt: '2026-01-01T00:00:00Z',
  };
  const now = new Date('2026-12-28T12:00:00Z');
  const sets: HistoricalSetEntry[] = [0, 1, 2, 3].map((i) => ({
    setId: `p_${i}`,
    sessionId: `ps_${i}`,
    sessionName: 'Push',
    sessionDate: `2026-12-${String(10 + i * 4).padStart(2, '0')}T10:00:00Z`,
    gymName: 'McFIT',
    exerciseId: 'bench',
    exerciseName: 'Bench Press',
    setNumber: 1,
    weightKg: 80,
    reps: 8,
    rpe: 8,
    isFailure: false,
  }));
  const lookup = new Map([['bench', { name: 'Bench Press', primaryMuscles: ['chest'] }]]);

  const insights = generateCoachInsights({
    profile,
    recentNutritionDays: [
      { logDate: '2026-12-27', calories: 2100, proteinG: 110, carbsG: 240, fatG: 65 },
      { logDate: '2026-12-26', calories: 2200, proteinG: 115, carbsG: 250, fatG: 70 },
    ],
    bodyMetrics: [
      { id: 'm1', recordedAt: '2026-12-27', weightKg: 76, waistCm: 80, neckCm: 38, hipsCm: null, chestCm: null, shouldersCm: null, armCm: null, thighCm: null, calfCm: null, note: '' },
    ],
    sessions: [],
    allSets: sets,
    exerciseLookup: lookup,
    now,
  });

  assert.ok(insights.length >= 3);
  assert.ok(insights.some((i) => i.category === 'nutrition'));
  assert.ok(insights.some((i) => i.category === 'plateau'));
});
