import type { SavedFood } from '../types/models';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function normalizeFoodKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computePer100g(
  portionGrams: number,
  calories: number,
  proteinG: number,
  carbsG: number,
  fatG: number
): {
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
} {
  const safeGrams = Math.max(1, Number.isFinite(portionGrams) ? portionGrams : 100);
  const factor = 100 / safeGrams;
  return {
    kcalPer100g: round1(Math.max(0, calories) * factor),
    proteinPer100g: round1(Math.max(0, proteinG) * factor),
    carbsPer100g: round1(Math.max(0, carbsG) * factor),
    fatPer100g: round1(Math.max(0, fatG) * factor),
  };
}

export function scaleSavedFoodForGrams(
  food: Pick<SavedFood, 'kcalPer100g' | 'proteinPer100g' | 'carbsPer100g' | 'fatPer100g'>,
  grams: number
): {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
} {
  const safeGrams = Math.max(0, Number.isFinite(grams) ? grams : 0);
  const factor = safeGrams / 100;
  return {
    calories: Math.round(food.kcalPer100g * factor),
    proteinG: round1(food.proteinPer100g * factor),
    carbsG: round1(food.carbsPer100g * factor),
    fatG: round1(food.fatPer100g * factor),
  };
}
