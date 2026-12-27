import assert from 'node:assert/strict';
import test from 'node:test';
import {
  areExercisesBiomechanicallyComparable,
  classifyMovementPattern,
} from '../src/utils/movementPattern.ts';
import {
  computePeriodComparisonStats,
  computeRadarMuscleDistribution,
  type HistoricalSetEntry,
} from '../src/services/analytics/progressionEngine.ts';
import {
  parseCsvRows,
  parseHevyCsv,
  parseHevyDate,
} from '../src/services/import/hevyCsvImporter.ts';
import {
  formatDurationHuman,
  formatRelativeItalianDate,
} from '../src/utils/exifDate.ts';
import type { WorkoutSession } from '../src/types/models.ts';

test('classifyMovementPattern and comparability allow valid pairs and block invalid pairs', () => {
  const rowMachine = {
    name: 'Seated Cable Rows',
    primaryMuscles: ['middle back'],
    mechanic: 'compound',
    force: 'pull',
  };
  const tbar = {
    name: 'T-Bar Row with Handle',
    primaryMuscles: ['middle back'],
    mechanic: 'compound',
    force: 'pull',
  };
  const bench = {
    name: 'Barbell Bench Press - Medium Grip',
    primaryMuscles: ['chest'],
    mechanic: 'compound',
    force: 'push',
  };
  const chestPress = {
    name: 'Machine Bench Press',
    primaryMuscles: ['chest'],
    mechanic: 'compound',
    force: 'push',
  };
  const latPulldown = {
    name: 'Wide-Grip Lat Pulldown',
    primaryMuscles: ['lats'],
    mechanic: 'compound',
    force: 'pull',
  };
  const pullups = {
    name: 'Pullups',
    primaryMuscles: ['lats'],
    mechanic: 'compound',
    force: 'pull',
  };
  const squat = {
    name: 'Barbell Full Squat',
    primaryMuscles: ['quadriceps'],
    mechanic: 'compound',
    force: 'push',
  };
  const curl = {
    name: 'Barbell Curl',
    primaryMuscles: ['biceps'],
    mechanic: 'isolation',
    force: 'pull',
  };

  assert.equal(classifyMovementPattern(rowMachine), 'horizontal_pull');
  assert.equal(classifyMovementPattern(latPulldown), 'vertical_pull');
  assert.equal(classifyMovementPattern(bench), 'horizontal_push');
  assert.equal(classifyMovementPattern(squat), 'squat');
  assert.equal(classifyMovementPattern(curl), 'isolation_biceps');

  // Coppie valide
  assert.equal(areExercisesBiomechanicallyComparable(rowMachine, tbar), true);
  assert.equal(areExercisesBiomechanicallyComparable(bench, chestPress), true);
  assert.equal(areExercisesBiomechanicallyComparable(latPulldown, pullups), true);

  // Coppie bloccate
  assert.equal(areExercisesBiomechanicallyComparable(bench, latPulldown), false);
  assert.equal(areExercisesBiomechanicallyComparable(squat, curl), false);
  assert.equal(areExercisesBiomechanicallyComparable(rowMachine, latPulldown), false);
});

test('computeRadarMuscleDistribution excludes bench press from arms (triceps)', () => {
  const lookup = new Map([
    [
      'bench',
      {
        name: 'Barbell Bench Press',
        primaryMuscles: ['chest'],
        secondaryMuscles: ['triceps', 'shoulders'],
        mechanic: 'compound',
        force: 'push',
      },
    ],
    [
      'row',
      {
        name: 'Seated Cable Rows',
        primaryMuscles: ['middle back'],
        secondaryMuscles: ['biceps'],
        mechanic: 'compound',
        force: 'pull',
      },
    ],
  ]);

  const now = new Date('2026-12-27T12:00:00Z');
  const sets: HistoricalSetEntry[] = [
    {
      setId: '1',
      sessionId: 's1',
      sessionName: 'Push',
      sessionDate: '2026-12-20T12:00:00Z',
      exerciseId: 'bench',
      exerciseName: 'Barbell Bench Press',
      setNumber: 1,
      weightKg: 80,
      reps: 8,
      rpe: 8,
      isFailure: false,
    },
    {
      setId: '2',
      sessionId: 's1',
      sessionName: 'Push',
      sessionDate: '2026-12-20T12:00:00Z',
      exerciseId: 'bench',
      exerciseName: 'Barbell Bench Press',
      setNumber: 2,
      weightKg: 80,
      reps: 8,
      rpe: 8,
      isFailure: false,
    },
    {
      setId: '3',
      sessionId: 's2',
      sessionName: 'Pull',
      sessionDate: '2026-12-22T12:00:00Z',
      exerciseId: 'row',
      exerciseName: 'Seated Cable Rows',
      setNumber: 1,
      weightKg: 60,
      reps: 10,
      rpe: 8,
      isFailure: false,
    },
  ];

  const radar = computeRadarMuscleDistribution(sets, lookup, 30, now);
  assert.equal(radar.length, 6);
  const chest = radar.find((r) => r.axis === 'chest')!;
  const arms = radar.find((r) => r.axis === 'arms')!;
  const back = radar.find((r) => r.axis === 'back')!;

  assert.equal(chest.currentSets, 2);
  assert.equal(back.currentSets, 1);
  // Bench does NOT contribute to arms; only the 1 row set gives 0.25 arms
  assert.equal(arms.currentSets, 0.3);
});

test('computePeriodComparisonStats computes 2x2 deltas accurately', () => {
  const now = new Date('2026-12-27T12:00:00Z');
  const sessions: WorkoutSession[] = [
    {
      id: 'curr1',
      templateId: null,
      name: 'Upper',
      startedAt: '2026-12-20T10:00:00Z',
      finishedAt: '2026-12-20T11:00:00Z',
      durationSec: 3600,
      totalVolumeKg: 4000,
      notes: '',
      sets: [
        {
          id: 'a',
          sessionId: 'curr1',
          exerciseId: 'b',
          exerciseName: 'Bench',
          setNumber: 1,
          weightKg: 80,
          reps: 10,
          rpe: 8,
          isFailure: false,
          completed: true,
          restSeconds: 90,
          completedAt: '2026-12-20T11:00:00Z',
        },
      ],
    },
    {
      id: 'prev1',
      templateId: null,
      name: 'Upper Old',
      startedAt: '2026-11-15T10:00:00Z',
      finishedAt: '2026-11-15T10:45:00Z',
      durationSec: 2700,
      totalVolumeKg: 2500,
      notes: '',
      sets: [],
    },
  ];
  const stats = computePeriodComparisonStats(sessions, 30, now);
  assert.equal(stats.workouts, 1);
  assert.equal(stats.durationSec, 3600);
  assert.equal(stats.volumeKg, 4000);
  assert.equal(stats.sets, 1);
  assert.equal(stats.deltaWorkouts, 0);
  assert.equal(stats.deltaVolumeKg, 1500);
  assert.equal(stats.deltaDurationSec, 900);
});

test('parseHevyCsv parses quoted fields, groups workouts and detects failure sets', () => {
  const csv = [
    'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe',
    '"Push Day","24 Dec 2026, 18:00","24 Dec 2026, 19:14","","Bench Press (Barbell)",,"buona esecuzione, pausa",0,normal,80,8,,,8.5',
    '"Push Day","24 Dec 2026, 18:00","24 Dec 2026, 19:14","","Bench Press (Barbell)",,"",1,failure,80,6,,,10',
    '"Leg Day","21 Dec 2026, 17:00","21 Dec 2026, 18:00","","Squat (Barbell)",,"",0,normal,100,5,,,9',
  ].join('\n');

  assert.equal(parseCsvRows(csv).length, 4);
  assert.ok(parseHevyDate('24 Dec 2026, 18:00') != null);

  const parsed = parseHevyCsv(csv);
  assert.equal(parsed.length, 2);
  const push = parsed.find((p) => p.title === 'Push Day')!;
  assert.equal(push.rows.length, 2);
  assert.equal(push.rows[1].setType, 'failure');
  assert.equal(push.durationSec, 74 * 60);
  assert.equal(push.totalVolumeKg, 80 * 8 + 80 * 6);
});

test('relative Italian date and human duration formatters work cleanly', () => {
  const now = new Date(2026, 11, 27, 15, 0, 0);
  assert.equal(formatRelativeItalianDate('2026-12-27T10:00:00Z', now), 'Oggi');
  assert.equal(formatRelativeItalianDate('2026-12-26T10:00:00Z', now), 'Ieri');
  assert.equal(formatRelativeItalianDate('2026-12-24T10:00:00Z', now), '3 giorni fa');
  assert.equal(formatDurationHuman(74 * 60), '1h 14min');
  assert.equal(formatDurationHuman(42 * 60), '42min');
});
