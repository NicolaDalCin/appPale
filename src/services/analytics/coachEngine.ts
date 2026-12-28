import type { BodyMetric, Exercise, UserProfile, WorkoutSession } from '../../types/models';
import { estimateBodyComposition } from '../../utils/bodyComposition';
import {
  getMuscleGroupMeta,
  mapRawMuscleToGroup,
  type MuscleGroupId,
} from '../../utils/muscles';
import { estimateE1RM, type HistoricalSetEntry } from './progressionEngine';

export type CoachCategory = 'nutrition' | 'strength' | 'proportions' | 'plateau' | 'momentum';

export interface CoachInsight {
  id: string;
  category: CoachCategory;
  tone: 'accent' | 'secondary' | 'warning';
  title: string;
  message: string;
}

export interface CoachInput {
  profile: UserProfile;
  recentNutritionDays: Array<{
    logDate: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  }>;
  bodyMetrics: BodyMetric[];
  sessions: WorkoutSession[];
  allSets: HistoricalSetEntry[];
  exerciseLookup: Map<string, Pick<Exercise, 'name' | 'primaryMuscles'>>;
  now?: Date;
}

const GOAL_PRIORITIES: Record<UserProfile['fitnessGoal'], MuscleGroupId[]> = {
  hypertrophy: ['chest', 'back', 'shoulders', 'quads', 'posterior'],
  aesthetics: ['shoulders', 'back', 'chest', 'core', 'calves'],
  strength: ['quads', 'posterior', 'chest', 'back'],
  recomp: ['back', 'quads', 'chest', 'shoulders', 'core'],
  longevity: ['core', 'posterior', 'back', 'quads', 'calves'],
};

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function generateCoachInsights(input: CoachInput): CoachInsight[] {
  const { profile, recentNutritionDays, bodyMetrics, allSets, exerciseLookup } = input;
  const now = input.now ?? new Date();
  const insights: CoachInsight[] = [];

  const latestMetric = bodyMetrics[0] ?? null;
  const latestWeight =
    bodyMetrics.find((m) => m.weightKg != null && m.weightKg > 0)?.weightKg ?? null;

  const bodyComp = latestMetric
    ? estimateBodyComposition({
        sex: profile.sex,
        heightCm: profile.heightCm,
        weightKg: latestWeight,
        neckCm: latestMetric.neckCm,
        waistCm: latestMetric.waistCm,
        hipsCm: latestMetric.hipsCm,
      })
    : null;

  // 1) Analisi Dieta vs Composizione Corporea / Obiettivo
  if (recentNutritionDays.length >= 2) {
    const validDays = recentNutritionDays.slice(0, 14).filter((d) => d.calories > 200);
    if (validDays.length >= 2) {
      const avgKcal = Math.round(
        validDays.reduce((acc, d) => acc + d.calories, 0) / validDays.length
      );
      const avgProt = round1(
        validDays.reduce((acc, d) => acc + d.proteinG, 0) / validDays.length
      );
      const goalKcal = profile.goals.calories;
      const kcalDiff = avgKcal - goalKcal;
      const targetProtPerKg = profile.fitnessGoal === 'recomp' ? 2.0 : 1.8;
      const protTarget = latestWeight
        ? Math.round(latestWeight * targetProtPerKg)
        : profile.goals.proteinG;

      let message = `Media ${validDays.length}g: ${avgKcal} kcal (${kcalDiff >= 0 ? '+' : ''}${kcalDiff}) e ${avgProt}g P.`;
      let tone: CoachInsight['tone'] = 'secondary';

      if (avgProt < protTarget * 0.85) {
        message += ` Proteine sotto target (~${protTarget}g): alza la quota per proteggere la massa magra.`;
        tone = 'warning';
      } else if (profile.fitnessGoal === 'recomp' && kcalDiff > 220) {
        message += ` Per la ricomposizione resta vicino al mantenimento o leggero deficit.`;
        tone = 'warning';
      } else if (profile.fitnessGoal === 'hypertrophy' && kcalDiff < -250) {
        message += ` Sei sotto target calorico per l'ipertrofia: valuta +150/200 kcal.`;
        tone = 'warning';
      } else {
        tone = 'accent';
      }

      if (bodyComp) {
        message += ` BF stimata ${bodyComp.bfPct}%${bodyComp.leanMassKg ? ` · FFM ${bodyComp.leanMassKg} kg` : ''}.`;
      }

      insights.push({
        id: 'coach_nutrition',
        category: 'nutrition',
        tone,
        title: 'Dieta e composizione corporea',
        message,
      });
    }
  } else if (bodyComp) {
    insights.push({
      id: 'coach_bodycomp',
      category: 'nutrition',
      tone: 'secondary',
      title: 'Stima composizione corporea',
      message: `BF% stimata: ${bodyComp.bfPct}%${bodyComp.leanMassKg ? ` · Massa magra ${bodyComp.leanMassKg} kg` : ''}${bodyComp.ffmi ? ` · FFMI ${bodyComp.ffmi}` : ''}. Registra i pasti per incrociarla con le calorie.`,
    });
  }

  // 2) Forza relativa / Massa Magra
  if (latestWeight && allSets.length > 0) {
    const cutoff30 = now.getTime() - 30 * 86400000;
    let bestRel: { name: string; e1rm: number; ratio: number } | null = null;
    for (const s of allSets) {
      if (s.excludeFrom1RM) continue;
      if (new Date(s.sessionDate).getTime() < cutoff30) continue;
      const e1 = estimateE1RM(s.weightKg, s.reps);
      const refWeight = bodyComp?.leanMassKg ?? latestWeight;
      if (e1 <= 0 || refWeight <= 0) continue;
      const ratio = e1 / refWeight;
      if (!bestRel || ratio > bestRel.ratio) {
        bestRel = {
          name: exerciseLookup.get(s.exerciseId)?.name ?? s.exerciseName,
          e1rm: e1,
          ratio,
        };
      }
    }
    if (bestRel) {
      const refLabel = bodyComp?.leanMassKg ? 'FFM' : 'peso corporeo';
      insights.push({
        id: 'coach_rel_strength',
        category: 'strength',
        tone: 'accent',
        title: 'Forza relativa (ultimi 30g)',
        message: `${bestRel.name}: 1RM ${bestRel.e1rm} kg (${bestRel.ratio.toFixed(2)}× ${refLabel})${bodyComp?.ffmi ? ` · FFMI ${bodyComp.ffmi}` : ''}.`,
      });
    }
  }

  // 3) Proporzioni / Priorità settimanali rispetto a obiettivo + sesso (con Core e Polpacci separati)
  if (allSets.length > 0) {
    const cutoff28 = now.getTime() - 28 * 86400000;
    const counts = new Map<MuscleGroupId, number>();
    for (const s of allSets) {
      if (new Date(s.sessionDate).getTime() < cutoff28) continue;
      const ex = exerciseLookup.get(s.exerciseId);
      if (!ex?.primaryMuscles?.length) continue;
      const grp = mapRawMuscleToGroup(ex.primaryMuscles[0]);
      counts.set(grp, (counts.get(grp) ?? 0) + 1);
    }

    const basePriorities = GOAL_PRIORITIES[profile.fitnessGoal] ?? GOAL_PRIORITIES.hypertrophy;
    const priorities: MuscleGroupId[] =
      profile.sex === 'female' && !basePriorities.includes('posterior')
        ? ['posterior', ...basePriorities]
        : basePriorities;

    let weakest: { group: MuscleGroupId; weeklySets: number } | null = null;
    for (const grp of priorities) {
      const weekly = round1((counts.get(grp) ?? 0) / 4);
      if (!weakest || weekly < weakest.weeklySets) {
        weakest = { group: grp, weeklySets: weekly };
      }
    }

    if (weakest && weakest.weeklySets < 8) {
      const meta = getMuscleGroupMeta(weakest.group);
      insights.push({
        id: 'coach_proportions',
        category: 'proportions',
        tone: 'secondary',
        title: `Priorità ${meta.label}`,
        message: `Media di ${weakest.weeklySets} serie/sett. negli ultimi 28g: aggiungerne 2–4 aiuta il tuo obiettivo.`,
      });
    }
  }

  // 4) Stalli (4+ sedute valide senza progressione) & Anomalie positive
  const byBucket = new Map<
    string,
    { exerciseName: string; gymName: string; sessions: Map<string, { dateKey: string; bestE1RM: number }> }
  >();
  for (const s of allSets) {
    if (s.excludeFrom1RM) continue;
    const e1 = estimateE1RM(s.weightKg, s.reps);
    if (e1 <= 0) continue;
    const gym = (s.gymName ?? '').trim();
    const key = `${s.exerciseId}::${gym.toLowerCase()}`;
    if (!byBucket.has(key)) {
      byBucket.set(key, {
        exerciseName: exerciseLookup.get(s.exerciseId)?.name ?? s.exerciseName,
        gymName: gym,
        sessions: new Map(),
      });
    }
    const bucket = byBucket.get(key)!;
    const dk = s.sessionDate.slice(0, 10);
    const prev = bucket.sessions.get(s.sessionId);
    if (!prev || e1 > prev.bestE1RM) {
      bucket.sessions.set(s.sessionId, { dateKey: dk, bestE1RM: e1 });
    }
  }

  let plateauFound: CoachInsight | null = null;
  let momentumFound: CoachInsight | null = null;

  for (const bucket of byBucket.values()) {
    const timeline = Array.from(bucket.sessions.values()).sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    );
    if (timeline.length >= 4 && !plateauFound) {
      const last4 = timeline.slice(-4);
      const first = last4[0].bestE1RM;
      const last = last4[3].bestE1RM;
      const max4 = Math.max(...last4.map((x) => x.bestE1RM));
      if (max4 <= first * 1.015 && last <= first * 1.015) {
        plateauFound = {
          id: 'coach_plateau',
          category: 'plateau',
          tone: 'warning',
          title: `Stallo su ${bucket.exerciseName}`,
          message: `4 sedute stabili (~${round1(last)} kg 1RM${bucket.gymName ? ` · ${bucket.gymName}` : ''}): prova un cambio rep range o un breve scarico.`,
        };
      }
    }
    if (timeline.length >= 3 && !momentumFound) {
      const prev2Avg = (timeline[timeline.length - 3].bestE1RM + timeline[timeline.length - 2].bestE1RM) / 2;
      const latest = timeline[timeline.length - 1].bestE1RM;
      if (prev2Avg > 0 && latest >= prev2Avg * 1.12) {
        const pct = Math.round(((latest - prev2Avg) / prev2Avg) * 100);
        momentumFound = {
          id: 'coach_momentum',
          category: 'momentum',
          tone: 'accent',
          title: `Salto su ${bucket.exerciseName}`,
          message: `+${pct}% rispetto alle 2 sedute precedenti (${round1(latest)} kg 1RM). Ottimo momento per consolidare il carico.`,
        };
      }
    }
  }

  if (plateauFound) insights.push(plateauFound);
  if (momentumFound) insights.push(momentumFound);

  if (insights.length === 0) {
    insights.push({
      id: 'coach_welcome',
      category: 'strength',
      tone: 'secondary',
      title: 'Pronto ad analizzare i dati',
      message: 'Registra allenamenti, pasti e misure (Altezza, Collo, Vita) per sbloccare i consigli personalizzati del Coach.',
    });
  }

  return insights.slice(0, 5);
}
