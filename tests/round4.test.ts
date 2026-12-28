import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeForceCurve,
  compareHypertrophyProfiles,
  getProfileCurveAndStretchBadge,
} from '../src/services/biomechanics/biomechanicsEngine.ts';
import { buildDefaultProfileForExercise } from '../src/utils/movementPattern.ts';
import {
  computePer100g,
  normalizeFoodKey,
  scaleSavedFoodForGrams,
} from '../src/utils/nutritionHelpers.ts';

const mkEx = (id: string, name: string, equipment: string, primary: string) => ({
  id,
  name,
  force: 'pull',
  level: 'intermediate',
  mechanic: 'isolation',
  equipment,
  primaryMuscles: [primary],
  secondaryMuscles: [],
  instructions: [],
  category: 'strength',
  images: [],
  isCustom: false,
});

test('getProfileCurveAndStretchBadge distinguishes Bayesian Curl from Preacher Curl', () => {
  const bayesianProfile = buildDefaultProfileForExercise(
    mkEx('bay', 'Bayesian Cable Curl', 'cable', 'biceps')
  );
  const preacherProfile = buildDefaultProfileForExercise(
    mkEx('pre', 'Preacher Curl', 'barbell', 'biceps')
  );
  const bay10 = analyzeForceCurve(bayesianProfile, 10, { includeTare: false });
  const pre10 = analyzeForceCurve(preacherProfile, 10, { includeTare: false });

  assert.equal(getProfileCurveAndStretchBadge(bayesianProfile, bay10), 'Costante / Stretch spalla');
  assert.equal(getProfileCurveAndStretchBadge(preacherProfile, pre10), 'Picco in allungamento');
});

test('compareHypertrophyProfiles suggests Alterna A & B for complementary curls and valid advice for chest presses', () => {
  const bayesian = buildDefaultProfileForExercise(
    mkEx('bay', 'Bayesian Cable Curl', 'cable', 'biceps')
  );
  const preacher = buildDefaultProfileForExercise(
    mkEx('pre', 'Preacher Curl', 'barbell', 'biceps')
  );
  const bay10 = analyzeForceCurve(bayesian, 10, { includeTare: false });
  const pre10 = analyzeForceCurve(preacher, 10, { includeTare: false });

  const curlAdvice = compareHypertrophyProfiles(bayesian, bay10, preacher, pre10);
  assert.equal(curlAdvice.verdictType, 'alternate');
  assert.equal(curlAdvice.badgeLabel, 'Alterna A & B');
  assert.ok(curlAdvice.sourceStrength.length > 5);
  assert.ok(curlAdvice.targetStrength.length > 5);
  assert.notEqual(curlAdvice.sourceStrength, curlAdvice.targetStrength);

  const bench = buildDefaultProfileForExercise(
    mkEx('bb', 'Barbell Bench Press', 'barbell', 'chest')
  );
  const chestPress = buildDefaultProfileForExercise(
    mkEx('cp', 'Chest Press Convergente (Macchina)', 'machine', 'chest')
  );
  const bench10 = analyzeForceCurve(bench, 10, { includeTare: false });
  const cp10 = analyzeForceCurve(chestPress, 10, { includeTare: false });
  const chestAdvice = compareHypertrophyProfiles(bench, bench10, chestPress, cp10);
  assert.ok(chestAdvice.badgeLabel.length > 0);
  assert.ok(chestAdvice.sourceStrength.length > 5);
  assert.ok(chestAdvice.targetStrength.length > 5);
});

test('nutrition helpers normalize keys, compute per-100g values, and scale portions accurately', () => {
  assert.equal(normalizeFoodKey('  Pasta   Lidl  Integrale '), 'pasta lidl integrale');
  const per100 = computePer100g(100, 350, 12, 70, 2);
  assert.deepEqual(per100, {
    kcalPer100g: 350,
    proteinPer100g: 12,
    carbsPer100g: 70,
    fatPer100g: 2,
  });

  const scaled = scaleSavedFoodForGrams(per100, 120);
  assert.deepEqual(scaled, {
    calories: 420,
    proteinG: 14.4,
    carbsG: 84,
    fatG: 2.4,
  });

  const per100From80 = computePer100g(80, 280, 9.6, 56, 1.6);
  assert.equal(per100From80.kcalPer100g, 350);
  assert.equal(per100From80.proteinPer100g, 12);
});
