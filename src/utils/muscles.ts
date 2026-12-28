import type { Exercise } from '../types/models';

export type MuscleGroupId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'posterior'
  | 'core'
  | 'calves';

export interface MuscleGroupMeta {
  id: MuscleGroupId;
  label: string;
  shortLabel: string;
  color: string;
  rawMuscles: string[];
}

export const MUSCLE_GROUPS: MuscleGroupMeta[] = [
  {
    id: 'chest',
    label: 'Petto',
    shortLabel: 'Petto',
    color: '#A3E635',
    rawMuscles: ['chest'],
  },
  {
    id: 'back',
    label: 'Schiena',
    shortLabel: 'Schiena',
    color: '#38BDF8',
    rawMuscles: ['lats', 'middle back', 'traps'],
  },
  {
    id: 'shoulders',
    label: 'Spalle',
    shortLabel: 'Spalle',
    color: '#F59E0B',
    rawMuscles: ['shoulders', 'neck'],
  },
  {
    id: 'biceps',
    label: 'Bicipiti',
    shortLabel: 'Bicipiti',
    color: '#C084FC',
    rawMuscles: ['biceps', 'forearms'],
  },
  {
    id: 'triceps',
    label: 'Tricipiti',
    shortLabel: 'Tricipiti',
    color: '#FB7185',
    rawMuscles: ['triceps'],
  },
  {
    id: 'quads',
    label: 'Quadricipiti',
    shortLabel: 'Quad.',
    color: '#34D399',
    rawMuscles: ['quadriceps'],
  },
  {
    id: 'posterior',
    label: 'Femorali e Glutei',
    shortLabel: 'Glutei/Fem.',
    color: '#2DD4BF',
    rawMuscles: ['hamstrings', 'glutes', 'adductors', 'abductors'],
  },
  {
    id: 'core',
    label: 'Core',
    shortLabel: 'Core',
    color: '#94A3B8',
    rawMuscles: ['abdominals', 'obliques', 'lower back'],
  },
  {
    id: 'calves',
    label: 'Polpacci',
    shortLabel: 'Polpacci',
    color: '#F472B6',
    rawMuscles: ['calves'],
  },
];

const RAW_TO_GROUP: Record<string, MuscleGroupId> = {};
for (const g of MUSCLE_GROUPS) {
  for (const m of g.rawMuscles) {
    RAW_TO_GROUP[m.toLowerCase()] = g.id;
  }
}

export const MUSCLE_GROUP_MAP: Record<MuscleGroupId, MuscleGroupMeta> = MUSCLE_GROUPS.reduce(
  (acc, g) => {
    acc[g.id] = g;
    return acc;
  },
  {} as Record<MuscleGroupId, MuscleGroupMeta>
);

const MUSCLE_LABELS_IT: Record<string, string> = {
  abdominals: 'Addominali',
  abductors: 'Abduttori',
  adductors: 'Adduttori',
  biceps: 'Bicipiti',
  calves: 'Polpacci',
  chest: 'Petto',
  forearms: 'Avambracci',
  glutes: 'Glutei',
  hamstrings: 'Femorali',
  lats: 'Dorsali',
  'lower back': 'Parte bassa della schiena',
  'middle back': 'Parte superiore della schiena',
  neck: 'Collo',
  quadriceps: 'Quadricipiti',
  shoulders: 'Spalle',
  traps: 'Trapezi',
  triceps: 'Tricipiti',
};

const EQUIPMENT_LABELS_IT: Record<string, string> = {
  barbell: 'Bilanciere',
  dumbbell: 'Manubrio',
  machine: 'Macchina',
  cable: 'Cavo',
  'body only': 'Nessuna',
  kettlebells: 'Kettlebell',
  bands: 'Fascia di resistenza',
  plate: 'Disco',
  suspension: 'Fasce di sospensione',
  'e-z curl bar': 'Bilanciere EZ',
  'exercise ball': 'Fitball',
  'foam roll': 'Foam roller',
  'medicine ball': 'Palla medica',
  other: 'Altro',
};

const LEVEL_LABELS_IT: Record<string, string> = {
  beginner: 'Base',
  intermediate: 'Intermedio',
  expert: 'Avanzato',
};

export interface RawMuscleOption {
  id: string;
  label: string;
  view: 'front' | 'back';
}

export const UPPER_BODY_MUSCLES: RawMuscleOption[] = [
  { id: 'abdominals', label: 'Addominali', view: 'front' },
  { id: 'forearms', label: 'Avambracci', view: 'front' },
  { id: 'biceps', label: 'Bicipiti', view: 'front' },
  { id: 'neck', label: 'Collo', view: 'front' },
  { id: 'lats', label: 'Dorsali', view: 'back' },
  { id: 'lower back', label: 'Parte bassa della schiena', view: 'back' },
  { id: 'middle back', label: 'Parte superiore della schiena', view: 'back' },
  { id: 'chest', label: 'Petto', view: 'front' },
  { id: 'shoulders', label: 'Spalle', view: 'front' },
  { id: 'traps', label: 'Trapezi', view: 'back' },
  { id: 'triceps', label: 'Tricipiti', view: 'back' },
];

export const LOWER_BODY_MUSCLES: RawMuscleOption[] = [
  { id: 'abductors', label: 'Abduttori', view: 'back' },
  { id: 'adductors', label: 'Adduttori', view: 'front' },
  { id: 'glutes', label: 'Glutei', view: 'back' },
  { id: 'hamstrings', label: 'Femorali', view: 'back' },
  { id: 'quadriceps', label: 'Quadricipiti', view: 'front' },
  { id: 'calves', label: 'Polpacci', view: 'back' },
];

export const ALL_RAW_MUSCLES: RawMuscleOption[] = [
  ...UPPER_BODY_MUSCLES,
  ...LOWER_BODY_MUSCLES,
];

export interface EquipmentFilterOption {
  id: string;
  label: string;
  matchValues: string[];
}

export const EQUIPMENT_FILTER_CARDS: EquipmentFilterOption[] = [
  { id: 'body only', label: 'Nessuna', matchValues: ['body only', 'none', 'bodyweight'] },
  { id: 'barbell', label: 'Bilanciere', matchValues: ['barbell', 'e-z curl bar'] },
  { id: 'plate', label: 'Disco', matchValues: ['plate'] },
  { id: 'suspension', label: 'Fasce di sospensione', matchValues: ['suspension'] },
  { id: 'bands', label: 'Fascia di resistenza', matchValues: ['bands'] },
  { id: 'kettlebells', label: 'Kettlebell', matchValues: ['kettlebells', 'kettlebell'] },
  { id: 'machine', label: 'Macchina', matchValues: ['machine'] },
  { id: 'dumbbell', label: 'Manubrio', matchValues: ['dumbbell'] },
  { id: 'cable', label: 'Cavo', matchValues: ['cable'] },
  { id: 'other', label: 'Altro', matchValues: ['other', 'exercise ball', 'foam roll', 'medicine ball'] },
];

export function matchesEquipmentFilter(
  exerciseEquipment: string | null | undefined,
  filterId: string
): boolean {
  if (!filterId || filterId === 'all') return true;
  const normalized = (exerciseEquipment ?? 'body only').trim().toLowerCase();
  const card = EQUIPMENT_FILTER_CARDS.find((c) => c.id === filterId);
  if (card) {
    return card.matchValues.includes(normalized);
  }
  return normalized === filterId.toLowerCase();
}

export function mapRawMuscleToGroup(rawMuscle?: string | null): MuscleGroupId {
  if (!rawMuscle) return 'core';
  return RAW_TO_GROUP[rawMuscle.trim().toLowerCase()] ?? 'core';
}

export function getPrimaryMuscleGroup(
  exercise: Pick<Exercise, 'primaryMuscles'>
): MuscleGroupId {
  return mapRawMuscleToGroup(exercise.primaryMuscles[0]);
}

export function getMuscleGroupMeta(groupId: MuscleGroupId): MuscleGroupMeta {
  return MUSCLE_GROUP_MAP[groupId];
}

export function getMuscleLabelIt(rawMuscle?: string | null): string {
  if (!rawMuscle) return 'Petto';
  const key = rawMuscle.trim().toLowerCase();
  if (key === 'other' || key === '') return 'Generale';
  return MUSCLE_LABELS_IT[key] ?? rawMuscle;
}

export function getEquipmentLabelIt(equipment?: string | null): string {
  if (!equipment) return 'Nessuna';
  const key = equipment.trim().toLowerCase();
  return EQUIPMENT_LABELS_IT[key] ?? equipment;
}

export function getLevelLabelIt(level?: string | null): string {
  if (!level) return 'Intermedio';
  const key = level.trim().toLowerCase();
  return LEVEL_LABELS_IT[key] ?? level;
}

export function getRawMusclesForGroup(groupId: MuscleGroupId): string[] {
  return MUSCLE_GROUP_MAP[groupId]?.rawMuscles ?? [];
}

/**
 * Normalizza un nome/sinonimo di attrezzatura (IT/EN) nell'ID canonico di EQUIPMENT_FILTER_CARDS.
 */
export function canonicalizeEquipment(raw?: string | null): string {
  const n = (raw ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!n) return 'other';
  if (/\b(bilanciere|barbell|e-z curl bar|ez curl bar|ez bar|ez-bar|e-z|bb)\b/.test(n)) {
    return 'barbell';
  }
  if (/\b(manubri|manubrio|dumbbell|dumbbells|db)\b/.test(n)) {
    return 'dumbbell';
  }
  if (/\b(cavo|cavi|cable|cables|pulley|corda|rope)\b/.test(n)) {
    return 'cable';
  }
  if (/\b(macchina|macchinario|machine|multipower|smith|smith machine|pec deck|leg press|hack squat|pendulum)\b/.test(n)) {
    return 'machine';
  }
  if (/\b(band|bands|banda|bande|elastico|elastici|fascia di resistenza|resistance band|resistance bands)\b/.test(n)) {
    return 'bands';
  }
  if (/\b(kettlebell|kettlebells|kb)\b/.test(n)) {
    return 'kettlebells';
  }
  if (/\b(disco|dischi|plate|plates|piastra)\b/.test(n)) {
    return 'plate';
  }
  if (/\b(trx|sospensione|suspension|fasce di sospensione|anelli|rings)\b/.test(n)) {
    return 'suspension';
  }
  if (/\b(corpo libero|body only|bodyweight|nessuna|none)\b/.test(n)) {
    return 'body only';
  }
  return 'other';
}

/**
 * Estrae l'attrezzatura dal titolo di un esercizio, dando massima priorità
 * ai segmenti tra parentesi (es. "(Manubrio)", "(Macchina)", "(Cavo)", "(Banda)", "(Multipower)").
 * Restituisce `null` se non è presente alcuna indicazione esplicita di attrezzatura.
 */
export function extractEquipmentFromTitle(title: string): string | null {
  const parenRegex = /\(([^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(title)) !== null) {
    const inside = match[1]?.trim();
    if (!inside) continue;
    const mapped = canonicalizeEquipment(inside);
    if (mapped !== 'other') {
      return mapped;
    }
  }

  const n = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/\b(cavo|cavi|cable|pulley|rope|corda)\b/.test(n)) return 'cable';
  if (/\b(manubri|manubrio|dumbbell|dumbbells|db)\b/.test(n)) return 'dumbbell';
  if (/\b(bilanciere|barbell|ez bar|ez-bar|e-z|bb)\b/.test(n)) return 'barbell';
  if (/\b(kettlebell|kettlebells|kb)\b/.test(n)) return 'kettlebells';
  if (/\b(band|bands|banda|bande|elastico|elastici|fascia di resistenza)\b/.test(n)) return 'bands';
  if (/\b(trx|sospensione|suspension|anelli|rings)\b/.test(n)) return 'suspension';
  if (/\b(disco|dischi|plate|piastra)\b/.test(n)) return 'plate';
  if (/\b(corpo libero|bodyweight|pull-?up|chin-?up|trazioni|push-?up|piegamenti|plank|dip)\b/.test(n)) {
    return 'body only';
  }
  if (/\b(macchina|macchinario|machine|smith|multipower|pec deck|leg press|hack squat|pendulum)\b/.test(n)) {
    return 'machine';
  }
  return null;
}

/**
 * Classificazione intelligente IT/EN del muscolo primario e attrezzatura dal nome esercizio.
 * Ordine critico: Spalle viene controllato PRIMA di Dorsali (`lat`) così "Alzate Laterali"
 * non viene mai classificato come `lats`.
 * Non restituisce mai 'other' come muscolo primario.
 */
export function inferMuscleAndEquipmentFromName(title: string): {
  muscle: string;
  secondary: string[];
  equipment: string;
} {
  const n = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Attrezzatura (priorità esplicita alle parentesi nel titolo)
  const equipment = extractEquipmentFromTitle(title) ?? 'machine';

  // Rimuove qualificatori di appoggio (es. "con petto appoggiato", "chest-supported") prima di valutare il muscolo target
  const movementText = n
    .replace(
      /\b(con\s+petto\s+appoggiato|petto\s+appoggiato|in\s+appoggio\s+(?:al\s+)?petto|appoggiato\s+(?:al\s+)?petto|chest[\s-]?supported)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  // 1) Spalle (PRIMA di lats per evitare match di "lat" dentro "laterali"!)
  if (
    /\b(alzate laterali|lateral raise|alzate frontali|front raise|military|shoulder press|lento avanti|arnold|overhead press|ohp|face pull|rear delt|reverse fly|alzate posteriori|y-?raise|spalle|deltoid|deltoidi|upright row|tirate al mento|spinte.*spalle|shoulder)\b/.test(
      movementText
    )
  ) {
    return { muscle: 'shoulders', secondary: ['triceps', 'traps'], equipment };
  }

  // 2) Addome / Core
  if (/\b(crunch|plank|sit-?up|leg raise|knee raise|ab wheel|russian twist|pallof|abs|addom|addomin|obliqu|core)\b/.test(movementText)) {
    return { muscle: 'abdominals', secondary: [], equipment };
  }

  // 3) Gambe (prima di biceps per "leg curl" e di chest per "leg press")
  if (/\b(leg curl|hamstring curl|femorali|hamstring|nordic|rdl|romanian|stacco rumeno|stiff-?leg|good morning)\b/.test(movementText)) {
    return { muscle: 'hamstrings', secondary: ['glutes', 'lower back'], equipment };
  }
  if (/\b(hip thrust|glute bridge|glutei|glutes|glute|kickback.*glute)\b/.test(movementText)) {
    return { muscle: 'glutes', secondary: ['hamstrings'], equipment };
  }
  if (/\b(calf|calves|polpacc|soleus|gastrocnem)\b/.test(movementText)) {
    return { muscle: 'calves', secondary: [], equipment };
  }
  if (/\b(abductor|abduttori|abduzione anca)\b/.test(movementText)) {
    return { muscle: 'abductors', secondary: ['glutes'], equipment };
  }
  if (/\b(adductor|adduttori|adduzione anca)\b/.test(movementText)) {
    return { muscle: 'adductors', secondary: [], equipment };
  }
  if (/\b(deadlift|stacco|sumo deadlift)\b/.test(movementText)) {
    return { muscle: 'hamstrings', secondary: ['glutes', 'lower back'], equipment };
  }
  if (
    /\b(squat|leg press|pressa|leg extension|knee extension|affondi|lunge|split squat|bulgarian|bulgaro|step-?up|pendulum|hack squat|sissy|quadricip|quads)\b/.test(
      movementText
    )
  ) {
    return { muscle: 'quadriceps', secondary: ['glutes'], equipment };
  }

  // 4) Tricipiti (prima di chest per "jm press" / "french press")
  if (
    /\b(tricep|triceps|tricipit|pushdown|push down|french press|skull\s?crusher|katana|jm press|overhead.*extension|estensioni.*tricip|kickback|close-?grip bench)\b/.test(
      movementText
    )
  ) {
    return { muscle: 'triceps', secondary: [], equipment };
  }

  // 5) Bicipiti / Avambracci
  if (/\b(wrist curl|reverse curl.*forearm|avambracc|forearm|farmer|grip)\b/.test(movementText)) {
    return { muscle: 'forearms', secondary: ['biceps'], equipment };
  }
  if (/\b(bicep|biceps|bicipit|preacher|scott|bayesian|spider curl|hammer curl|concentration curl|curl)\b/.test(movementText)) {
    return { muscle: 'biceps', secondary: ['forearms'], equipment };
  }

  // 6) Schiena PRIMA di Petto (così "Rematore T Bar con Petto Appoggiato" / "Chest-Supported Row" -> lats!)
  if (/\b(shrug|scrollate|trapez|traps)\b/.test(movementText)) {
    return { muscle: 'traps', secondary: ['shoulders'], equipment };
  }
  if (/\b(hyperextension|iperestensioni|back extension|lombar|lower back)\b/.test(movementText)) {
    return { muscle: 'lower back', secondary: ['glutes', 'hamstrings'], equipment };
  }
  if (
    /\b(pulldowns?|pull-?downs?|lat\s+pull|lat\s+machine|pull-?ups?|chin-?ups?|trazioni|pullover|iliac)\b/.test(
      movementText
    )
  ) {
    return { muscle: 'lats', secondary: ['biceps', 'middle back'], equipment };
  }
  if (/\b(row|rows|rematore|pulley|t[\s-]?bar|high row|low row|schiena|dorsal|back)\b/.test(movementText)) {
    return { muscle: 'lats', secondary: ['middle back', 'biceps'], equipment };
  }

  // 7) Petto (su movementText privo di "con petto appoggiato")
  if (
    /\b(panca|bench|chest|petto|pettorali|croci|fly|flye|pec deck|pec fly|crossover|cross-?over|push-?up|piegamenti|flessioni|dips?|chest press|spinte.*pett|incline press)\b/.test(
      movementText
    )
  ) {
    return { muscle: 'chest', secondary: ['shoulders', 'triceps'], equipment };
  }

  // Fallback sensato: mai 'other'
  if (/\b(press|spinta)\b/.test(movementText)) {
    return { muscle: 'chest', secondary: ['shoulders'], equipment };
  }
  return { muscle: 'lats', secondary: [], equipment };
}

export type RadarAxisId = 'back' | 'chest' | 'core' | 'shoulders' | 'arms' | 'legs' | 'calves';

export interface RadarAxisMeta {
  id: RadarAxisId;
  label: string;
}

// Ordine poligonale orario su 7 assi (Core e Polpacci separati)
export const RADAR_AXES: RadarAxisMeta[] = [
  { id: 'back', label: 'Schiena' },
  { id: 'chest', label: 'Petto' },
  { id: 'core', label: 'Core' },
  { id: 'calves', label: 'Polpacci' },
  { id: 'legs', label: 'Gambe' },
  { id: 'arms', label: 'Braccia' },
  { id: 'shoulders', label: 'Spalle' },
];

export function mapRawMuscleToRadarAxis(rawMuscle?: string | null): RadarAxisId {
  const m = (rawMuscle ?? '').trim().toLowerCase();
  if (m === 'chest') return 'chest';
  if (m === 'lats' || m === 'middle back' || m === 'traps') return 'back';
  if (m === 'abdominals' || m === 'obliques' || m === 'lower back') return 'core';
  if (m === 'calves') return 'calves';
  if (m === 'shoulders' || m === 'neck') return 'shoulders';
  if (m === 'biceps' || m === 'triceps' || m === 'forearms') return 'arms';
  return 'legs';
}

export const QUICK_EQUIPMENT_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Tutto' },
  ...EQUIPMENT_FILTER_CARDS.map((c) => ({ id: c.id, label: c.label })),
];
