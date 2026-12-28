import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeExerciseAnalytics,
  computeMuscleProgression,
  computeMuscleVolumeDistribution,
  detectSetPRs,
  estimateE1RM,
  type HistoricalSetEntry,
} from '../src/services/analytics/progressionEngine.ts';

const makeSet = (
  overrides: Partial<HistoricalSetEntry> & Pick<HistoricalSetEntry, 'sessionId' | 'sessionDate' | 'exerciseId' | 'weightKg' | 'reps'>
): HistoricalSetEntry => ({
  setId: `${overrides.sessionId}_${overrides.exerciseId}_${Math.random()}`,
  sessionName: 'Test Session',
  exerciseName: overrides.exerciseId,
  setNumber: 1,
  rpe: 8,
  isFailure: false,
  ...overrides,
});

test('estimateE1RM uses Epley and exact 1RM for single rep', () => {
  assert.equal(estimateE1RM(100, 1), 100);
  assert.equal(estimateE1RM(100, 10), 133.3);
  assert.equal(estimateE1RM(0, 10), 0);
});

test('computeExerciseAnalytics tracks max weight, max volume, best e1RM and moving average', () => {
  const sets: HistoricalSetEntry[] = [
    makeSet({ sessionId: 's1', sessionDate: '2026-10-01T10:00:00Z', exerciseId: 'bench', weightKg: 80, reps: 8, setNumber: 1 }),
    makeSet({ sessionId: 's1', sessionDate: '2026-10-01T10:00:00Z', exerciseId: 'bench', weightKg: 80, reps: 8, setNumber: 2 }),
    makeSet({ sessionId: 's2', sessionDate: '2026-10-15T10:00:00Z', exerciseId: 'bench', weightKg: 85, reps: 6, setNumber: 1 }),
    makeSet({ sessionId: 's3', sessionDate: '2026-11-01T10:00:00Z', exerciseId: 'bench', weightKg: 90, reps: 5, setNumber: 1 }),
  ];
  const analytics = computeExerciseAnalytics('bench', sets);
  assert.equal(analytics.sessionsCount, 3);
  assert.equal(analytics.maxWeightKg, 90);
  assert.equal(analytics.maxSessionVolumeKg, 1280);
  assert.equal(analytics.bestE1RM, 105);
  assert.ok(analytics.sessionsChronological[2].movingAvgE1RM > 0);
});

test('detectSetPRs only triggers when history exists and metrics improve', () => {
  assert.deepEqual(
    detectSetPRs({ exerciseId: 'bench', exerciseName: 'Bench', weightKg: 100, reps: 5 }, undefined),
    []
  );
  const prs = detectSetPRs(
    { exerciseId: 'bench', exerciseName: 'Bench', weightKg: 90, reps: 6 },
    { exerciseId: 'bench', maxWeightKg: 85, bestE1RM: 100, bestSetVolumeKg: 500, hasHistory: true }
  );
  assert.equal(prs.length, 3);
  assert.deepEqual(
    prs.map((p) => p.type),
    ['weight', 'e1rm', 'volume']
  );
});

test('computeMuscleVolumeDistribution weights primary 1.0 and secondary 0.3 without double counting', () => {
  const lookup = new Map([
    [
      'bench',
      {
        primaryMuscles: ['chest'],
        secondaryMuscles: ['triceps', 'shoulders'],
      },
    ],
    [
      'curl',
      {
        primaryMuscles: ['biceps'],
        secondaryMuscles: ['forearms'], // same macro-group as biceps -> must NOT add 0.3
      },
    ],
  ]);

  const sets: HistoricalSetEntry[] = [
    makeSet({ sessionId: 's1', sessionDate: '2026-12-20T10:00:00Z', exerciseId: 'bench', weightKg: 80, reps: 8 }),
    makeSet({ sessionId: 's1', sessionDate: '2026-12-20T10:00:00Z', exerciseId: 'bench', weightKg: 80, reps: 8 }),
    makeSet({ sessionId: 's1', sessionDate: '2026-12-20T10:00:00Z', exerciseId: 'curl', weightKg: 16, reps: 10 }),
  ];

  const dist = computeMuscleVolumeDistribution(sets, lookup, 30, new Date('2026-12-27T12:00:00Z'));
  const chest = dist.find((d) => d.group === 'chest')!;
  const triceps = dist.find((d) => d.group === 'triceps')!;
  const biceps = dist.find((d) => d.group === 'biceps')!;

  assert.equal(chest.directSets, 2);
  assert.equal(chest.weightedSets, 2);
  assert.equal(triceps.directSets, 0);
  assert.equal(triceps.indirectSets, 2);
  assert.equal(triceps.weightedSets, 0.6);
  assert.equal(biceps.directSets, 1);
  assert.equal(biceps.indirectSets, 0);
  assert.equal(biceps.weightedSets, 1);
});

test('computeMuscleProgression uses ONLY primary muscle and moving average absorbs one tired day', () => {
  const lookup = new Map([
    [
      'bench',
      {
        name: 'Bench Press',
        primaryMuscles: ['chest'],
      },
    ],
  ]);

  const sets: HistoricalSetEntry[] = [
    // Baseline ~3 months ago: 100kg x 1 = 100
    makeSet({ sessionId: 's1', sessionDate: '2026-09-20T10:00:00Z', exerciseId: 'bench', weightKg: 100, reps: 1 }),
    // Recent strong sessions + one tired day
    makeSet({ sessionId: 's2', sessionDate: '2026-12-10T10:00:00Z', exerciseId: 'bench', weightKg: 112, reps: 1 }),
    makeSet({ sessionId: 's3', sessionDate: '2026-12-18T10:00:00Z', exerciseId: 'bench', weightKg: 112, reps: 1 }),
    makeSet({ sessionId: 's4', sessionDate: '2026-12-26T10:00:00Z', exerciseId: 'bench', weightKg: 98, reps: 1 }), // tired day
  ];

  const prog = computeMuscleProgression(sets, lookup, 3, new Date('2026-12-27T12:00:00Z'));
  assert.equal(prog.length, 1);
  assert.equal(prog[0].group, 'chest'); // MUST NOT affect triceps
  // Moving avg of last 3 = (112+112+98)/3 = 107.3 -> +7.3% even though yesterday was 98!
  assert.ok(prog[0].deltaPct > 6.5 && prog[0].deltaPct < 8.0, `unexpected deltaPct: ${prog[0].deltaPct}`);
});

test('computeMuscleProgression applies strict temporal filter, primary-only rule, arithmetic mean %, gym separation and excludeFrom1RM', () => {
  const lookup = new Map([
    ['bench', { name: 'Bench Press', primaryMuscles: ['chest'] }],
    ['fly', { name: 'Dumbbell Fly', primaryMuscles: ['chest'] }],
    ['squat', { name: 'Squat', primaryMuscles: ['quadriceps'] }],
  ]);
  const now = new Date('2026-12-27T12:00:00Z');

  const sets: HistoricalSetEntry[] = [
    // Squat trained only >3 months ago -> MUST NOT appear in 1M
    makeSet({ sessionId: 'sq1', sessionDate: '2026-08-10T10:00:00Z', exerciseId: 'squat', weightKg: 80, reps: 1, gymName: 'McFIT' }),
    makeSet({ sessionId: 'sq2', sessionDate: '2026-09-10T10:00:00Z', exerciseId: 'squat', weightKg: 130, reps: 1, gymName: 'McFIT' }),
    // Chest Exercise A (McFIT): 100 -> 110 (+10%) with 2 sessions in 1M
    makeSet({ sessionId: 'b1', sessionDate: '2026-12-05T10:00:00Z', exerciseId: 'bench', weightKg: 100, reps: 1, gymName: 'McFIT' }),
    makeSet({ sessionId: 'b2', sessionDate: '2026-12-20T10:00:00Z', exerciseId: 'bench', weightKg: 110, reps: 1, gymName: 'McFIT' }),
    // Chest Exercise A excluded session (travel gym outlier) -> MUST be ignored
    makeSet({ sessionId: 'b_excl', sessionDate: '2026-12-25T10:00:00Z', exerciseId: 'bench', weightKg: 40, reps: 1, gymName: 'McFIT', excludeFrom1RM: true }),
    // Chest Exercise A at FitUp (only 1 session) -> MUST NOT mix with McFIT
    makeSet({ sessionId: 'b_fitup', sessionDate: '2026-12-26T10:00:00Z', exerciseId: 'bench', weightKg: 50, reps: 1, gymName: 'FitUp' }),
    // Chest Exercise B (McFIT): 20 -> 20 (0%) across 3 sessions in 1M
    makeSet({ sessionId: 'f1', sessionDate: '2026-12-06T10:00:00Z', exerciseId: 'fly', weightKg: 20, reps: 1, gymName: 'McFIT' }),
    makeSet({ sessionId: 'f2', sessionDate: '2026-12-13T10:00:00Z', exerciseId: 'fly', weightKg: 20, reps: 1, gymName: 'McFIT' }),
    makeSet({ sessionId: 'f3', sessionDate: '2026-12-21T10:00:00Z', exerciseId: 'fly', weightKg: 20, reps: 1, gymName: 'McFIT' }),
  ];

  const prog1M = computeMuscleProgression(sets, lookup, 1, now);
  // Only chest should appear (quadriceps hidden, shoulders/triceps never polluted by bench)
  assert.equal(prog1M.length, 1);
  assert.equal(prog1M[0].group, 'chest');
  assert.equal(prog1M[0].exercisesCount, 2);
  // Weighted average gives Bench (compound, 1.35x) more weight than Fly (isolation, 1.0x)
  assert.ok(prog1M[0].deltaPct > 2.4 && prog1M[0].deltaPct < 3.5, `unexpected weighted deltaPct: ${prog1M[0].deltaPct}`);
  const totalWeightPct = prog1M[0].exerciseBreakdown.reduce((acc, e) => acc + e.weightPct, 0);
  assert.ok(totalWeightPct >= 99 && totalWeightPct <= 101, `unexpected weightPct sum: ${totalWeightPct}`);
  assert.equal(prog1M[0].exerciseBreakdown[0].gymName, 'McFIT');
});
