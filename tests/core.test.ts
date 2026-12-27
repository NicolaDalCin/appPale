import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeForceCurve,
  compareAndConvertLoad,
} from '../src/services/biomechanics/biomechanicsEngine.ts';
import {
  daysBetween,
  extractDateFromExif,
  isValidDateString,
  parseExifDateString,
  sortPhotosByCapturedDate,
} from '../src/utils/exifDate.ts';
import type { BiomechanicsProfile } from '../src/types/models.ts';

const machineRow: BiomechanicsProfile = {
  id: 'm1',
  name: 'Machine Row',
  exerciseId: 'Seated_Cable_Rows',
  exerciseName: 'Machine Row',
  gymLabel: 'Test',
  resistanceType: 'plate_loaded_lever',
  loadArmM: 0.42,
  effortArmM: 0.56,
  startAngleDeg: -22,
  endAngleDeg: 44,
  loadOffsetDeg: 18,
  armTareKg: 6.5,
  pulleyRatio: 1,
  camCurveFactor: 0,
  concentricTimeSec: 1.5,
  defaultReps: 10,
  notes: '',
  createdAt: '2026-01-01T00:00:00Z',
};

const tbarRow: BiomechanicsProfile = {
  id: 'm2',
  name: 'T-Bar Row',
  exerciseId: 'T-Bar_Row_with_Handle',
  exerciseName: 'T-Bar Row',
  gymLabel: 'Test',
  resistanceType: 'free_weight_tbar',
  loadArmM: 1.25,
  effortArmM: 1.48,
  startAngleDeg: 18,
  endAngleDeg: 58,
  loadOffsetDeg: 0,
  armTareKg: 10,
  pulleyRatio: 1,
  camCurveFactor: 0,
  concentricTimeSec: 1.4,
  defaultReps: 8,
  notes: '',
  createdAt: '2026-01-01T00:00:00Z',
};

test('analyzeForceCurve computes valid 10kg normalized metrics', () => {
  const analysis = analyzeForceCurve(machineRow, 10, { includeTare: false });
  assert.equal(analysis.nominalLoadKg, 10);
  assert.equal(analysis.points.length, 61);
  assert.ok(analysis.peakForceN >= analysis.avgForceN);
  assert.ok(analysis.avgForceN >= analysis.minForceN);
  assert.ok(analysis.workPerRepJ > 0);
  assert.ok(analysis.avgPowerW > 0);
  assert.ok(analysis.peakPowerW >= analysis.avgPowerW);
  assert.ok(Math.abs(analysis.avgPowerW - analysis.workPerRepJ / 1.5) < 0.2);
});

test('cable pulley 1:2 halves force vs 1:1 with identical geometry', () => {
  const cable1: BiomechanicsProfile = {
    ...machineRow,
    resistanceType: 'cable_pulley',
    loadArmM: 0.5,
    effortArmM: 0.5,
    pulleyRatio: 1,
  };
  const cable2: BiomechanicsProfile = {
    ...cable1,
    pulleyRatio: 2,
  };
  const a1 = analyzeForceCurve(cable1, 10, { includeTare: false });
  const a2 = analyzeForceCurve(cable2, 10, { includeTare: false });
  assert.ok(Math.abs(a1.avgForceN / a2.avgForceN - 2) < 0.05);
});

test('compareAndConvertLoad matches work and peak within tolerance', () => {
  const conv = compareAndConvertLoad(machineRow, 60, tbarRow);
  assert.ok(conv.equivalentLoadByWorkKg > 0);
  assert.ok(conv.equivalentLoadByPeakKg > 0);
  const workDiffRatio =
    Math.abs(conv.targetMatchedWorkAnalysis.workPerRepJ - conv.sourceAnalysis.workPerRepJ) /
    conv.sourceAnalysis.workPerRepJ;
  assert.ok(workDiffRatio < 0.05, `workDiffRatio too high: ${workDiffRatio}`);
});

test('EXIF date parser extracts original 2023 date accurately', () => {
  assert.equal(parseExifDateString('2023:08:15 14:22:01'), '2023-08-15');
  assert.equal(parseExifDateString('2023-01-03T09:10:00Z'), '2023-01-03');
  assert.equal(isValidDateString('2023-02-30'), false);
  const extracted = extractDateFromExif({
    DateTimeOriginal: '2023:07:14 19:05:32',
    DateTime: '2026:12:27 10:00:00',
  });
  assert.equal(extracted?.dateString, '2023-07-14');
});

test('sortPhotosByCapturedDate orders strictly by real capture date', () => {
  const items = [
    { id: 'imported_today_but_2023', capturedAt: '2023-05-10', importedAt: '2026-12-27T10:00:00Z' },
    { id: '2025_photo', capturedAt: '2025-11-01', importedAt: '2025-11-01T10:00:00Z' },
    { id: '2024_photo', capturedAt: '2024-02-20', importedAt: '2024-02-20T10:00:00Z' },
  ];
  const asc = sortPhotosByCapturedDate(items, 'asc');
  assert.deepEqual(
    asc.map((x) => x.id),
    ['imported_today_but_2023', '2024_photo', '2025_photo']
  );
  assert.equal(daysBetween('2023-05-10', '2023-05-20'), 10);
});
