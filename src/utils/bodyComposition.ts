import type { BiologicalSex } from '../types/models';

export interface BodyCompositionEstimate {
  bfPct: number;
  fatMassKg: number | null;
  leanMassKg: number | null;
  leanMassPct: number;
  ffmi: number | null;
  normalizedFfmi: number | null;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Stima della composizione corporea con formula U.S. Navy.
 * - Uomo / Altro: richiede Altezza (cm) + Collo (cm) + Vita (cm)
 * - Donna: richiede Altezza (cm) + Collo (cm) + Vita (cm) + Fianchi (cm)
 */
export function estimateBodyComposition(params: {
  sex: BiologicalSex;
  heightCm: number | null | undefined;
  weightKg: number | null | undefined;
  neckCm: number | null | undefined;
  waistCm: number | null | undefined;
  hipsCm?: number | null | undefined;
}): BodyCompositionEstimate | null {
  const { sex, heightCm, weightKg, neckCm, waistCm, hipsCm } = params;
  if (!heightCm || !neckCm || !waistCm) return null;
  if (heightCm <= 100 || neckCm <= 15 || waistCm <= 35) return null;

  let rawBf: number;
  if (sex === 'female') {
    if (!hipsCm || hipsCm <= 45) return null;
    const sum = waistCm + hipsCm - neckCm;
    if (sum <= 0) return null;
    rawBf =
      495 / (1.29579 - 0.35004 * Math.log10(sum) + 0.221 * Math.log10(heightCm)) - 450;
  } else {
    const diff = waistCm - neckCm;
    if (diff <= 0) return null;
    rawBf =
      495 / (1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(heightCm)) - 450;
  }

  if (!Number.isFinite(rawBf)) return null;
  const bfPct = round1(Math.min(60, Math.max(3, rawBf)));
  const leanMassPct = round1(100 - bfPct);

  if (weightKg && weightKg > 20) {
    const fatMassKg = round1((weightKg * bfPct) / 100);
    const leanMassKg = round1(weightKg - fatMassKg);
    const heightM = heightCm / 100;
    const ffmi = round1(leanMassKg / (heightM * heightM));
    const normalizedFfmi = round1(ffmi + 6.1 * (1.8 - heightM));
    return {
      bfPct,
      fatMassKg,
      leanMassKg,
      leanMassPct,
      ffmi,
      normalizedFfmi,
    };
  }

  return {
    bfPct,
    fatMassKg: null,
    leanMassKg: null,
    leanMassPct,
    ffmi: null,
    normalizedFfmi: null,
  };
}
