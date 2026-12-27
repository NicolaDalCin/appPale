import * as SecureStore from 'expo-secure-store';
import type {
  AIProvider,
  Exercise,
  ResistanceType,
  ScannedFoodResult,
  ScannedMachineResult,
} from '../../types/models';

const KEY_PROVIDER = 'irontrack_ai_provider';
const KEY_GEMINI = 'irontrack_gemini_api_key';
const KEY_OPENAI = 'irontrack_openai_api_key';

export interface AISettings {
  provider: AIProvider;
  geminiKey: string;
  openaiKey: string;
}

export async function loadAISettings(): Promise<AISettings> {
  const [providerRaw, geminiKey, openaiKey] = await Promise.all([
    SecureStore.getItemAsync(KEY_PROVIDER),
    SecureStore.getItemAsync(KEY_GEMINI),
    SecureStore.getItemAsync(KEY_OPENAI),
  ]);
  const provider: AIProvider = providerRaw === 'openai' ? 'openai' : 'gemini';
  return {
    provider,
    geminiKey: geminiKey ?? '',
    openaiKey: openaiKey ?? '',
  };
}

export async function saveAISettings(settings: AISettings): Promise<void> {
  await SecureStore.setItemAsync(KEY_PROVIDER, settings.provider);
  if (settings.geminiKey.trim()) {
    await SecureStore.setItemAsync(KEY_GEMINI, settings.geminiKey.trim());
  } else {
    await SecureStore.deleteItemAsync(KEY_GEMINI);
  }
  if (settings.openaiKey.trim()) {
    await SecureStore.setItemAsync(KEY_OPENAI, settings.openaiKey.trim());
  } else {
    await SecureStore.deleteItemAsync(KEY_OPENAI);
  }
}

export async function clearAllAIKeys(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(KEY_GEMINI),
    SecureStore.deleteItemAsync(KEY_OPENAI),
  ]);
}

export async function hasActiveApiKey(): Promise<{ configured: boolean; provider: AIProvider }> {
  const s = await loadAISettings();
  const key = s.provider === 'gemini' ? s.geminiKey : s.openaiKey;
  return { configured: key.trim().length > 8, provider: s.provider };
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('La risposta AI non contiene un JSON valido.');
  }
}

async function callGeminiVision(
  apiKey: string,
  base64Image: string,
  mimeType: string,
  prompt: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Image,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Errore Gemini API (${res.status}): ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini non ha restituito testo utilizzabile.');
  }
  return text;
}

async function callOpenAIVision(
  apiKey: string,
  base64Image: string,
  mimeType: string,
  prompt: string
): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64Image}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Errore OpenAI API (${res.status}): ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('OpenAI non ha restituito testo utilizzabile.');
  }
  return text;
}

async function runVisionPrompt(
  base64Image: string,
  mimeType: string,
  prompt: string
): Promise<Record<string, unknown>> {
  const settings = await loadAISettings();
  const key = settings.provider === 'gemini' ? settings.geminiKey : settings.openaiKey;
  if (!key.trim()) {
    throw new Error('API_KEY_MISSING');
  }
  const raw =
    settings.provider === 'gemini'
      ? await callGeminiVision(key.trim(), base64Image, mimeType, prompt)
      : await callOpenAIVision(key.trim(), base64Image, mimeType, prompt);
  return extractJsonObject(raw);
}

function toNum(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function analyzeFoodImage(
  base64Image: string,
  mimeType = 'image/jpeg'
): Promise<ScannedFoodResult> {
  const prompt = `Sei un nutrizionista esperto. Analizza la foto del piatto e rispondi SOLO in JSON valido in italiano con questa struttura esatta:
{
  "dishName": "stringa nome piatto",
  "ingredients": ["ingrediente 1", "ingrediente 2"],
  "portionGrams": numero intero stimato grammi totali,
  "calories": numero intero kcal totali,
  "proteinG": numero decimale grammi proteine,
  "carbsG": numero decimale grammi carboidrati,
  "fatG": numero decimale grammi grassi,
  "confidence": numero intero 0-100,
  "notes": "breve nota su condimenti o incertezze"
}`;

  const data = await runVisionPrompt(base64Image, mimeType, prompt);
  return {
    dishName: String(data.dishName || 'Piatto scansionato'),
    ingredients: Array.isArray(data.ingredients)
      ? data.ingredients.map((x) => String(x)).filter(Boolean)
      : [],
    portionGrams: Math.max(20, Math.round(toNum(data.portionGrams, 250))),
    calories: Math.max(0, Math.round(toNum(data.calories, 420))),
    proteinG: Math.max(0, Math.round(toNum(data.proteinG, 25) * 10) / 10),
    carbsG: Math.max(0, Math.round(toNum(data.carbsG, 45) * 10) / 10),
    fatG: Math.max(0, Math.round(toNum(data.fatG, 14) * 10) / 10),
    confidence: Math.min(100, Math.max(10, Math.round(toNum(data.confidence, 70)))),
    notes: String(data.notes || 'Stima visiva da foto: verifica la porzione prima di salvare.'),
  };
}

function normalizeResistanceType(raw: unknown): ResistanceType {
  const val = String(raw || '').toLowerCase();
  if (val.includes('cam')) return 'variable_cam';
  if (val.includes('cable') || val.includes('pulley') || val.includes('cavo')) return 'cable_pulley';
  if (val.includes('tbar') || val.includes('t-bar') || val.includes('free')) return 'free_weight_tbar';
  return 'plate_loaded_lever';
}

function findBestExerciseMatch(queryName: string, catalog: Exercise[]): Exercise | null {
  if (!queryName.trim() || catalog.length === 0) return null;
  const tokens = queryName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  let best: Exercise | null = null;
  let bestScore = 0;

  for (const ex of catalog) {
    const nameLower = ex.name.toLowerCase();
    let score = 0;
    if (nameLower === queryName.toLowerCase()) score += 100;
    if (nameLower.includes(queryName.toLowerCase())) score += 40;
    for (const tok of tokens) {
      if (nameLower.includes(tok)) score += 10;
    }
    if (score > bestScore) {
      bestScore = score;
      best = ex;
    }
  }
  return bestScore >= 10 ? best : null;
}

export async function analyzeMachineImage(
  base64Image: string,
  mimeType = 'image/jpeg',
  catalog: Exercise[] = []
): Promise<ScannedMachineResult> {
  const prompt = `Sei un ingegnere biomeccanico esperto di attrezzature da palestra. Osserva la foto del macchinario o esercizio (preferibilmente di profilo) e stima la geometria meccanica delle leve. Rispondi SOLO in JSON valido:
{
  "machineName": "nome in italiano/inglese del macchinario",
  "englishExerciseQuery": "nome inglese standard es: Seated Cable Rows, Chest Press, Lat Pulldown, T-Bar Row",
  "resistanceType": "plate_loaded_lever" | "variable_cam" | "cable_pulley" | "free_weight_tbar",
  "loadArmM": numero tra 0.2 e 1.6 (lunghezza stimata braccio di carico in metri),
  "effortArmM": numero tra 0.2 e 1.8 (lunghezza stimata braccio impugnatura in metri),
  "startAngleDeg": numero tra -60 e 60 (angolo iniziale rispetto all'orizzontale),
  "endAngleDeg": numero tra -60 e 75 (angolo finale rispetto all'orizzontale),
  "loadOffsetDeg": numero tra -45 e 45,
  "armTareKg": numero tra 0 e 25,
  "pulleyRatio": 1 oppure 2,
  "camCurveFactor": numero tra -0.3 e 0.3,
  "confidence": numero intero 0-100,
  "reasoning": "spiegazione sintetica in italiano della geometria stimata"
}`;

  const data = await runVisionPrompt(base64Image, mimeType, prompt);
  const engQuery = String(data.englishExerciseQuery || data.machineName || '');
  const matched = findBestExerciseMatch(engQuery, catalog);

  return {
    machineName: String(data.machineName || 'Macchinario palestra'),
    matchedExerciseId: matched?.id ?? null,
    matchedExerciseName: matched?.name ?? engQuery ?? 'Esercizio personalizzato',
    resistanceType: normalizeResistanceType(data.resistanceType),
    loadArmM: Math.min(1.8, Math.max(0.15, toNum(data.loadArmM, 0.45))),
    effortArmM: Math.min(1.9, Math.max(0.2, toNum(data.effortArmM, 0.55))),
    startAngleDeg: Math.min(60, Math.max(-60, toNum(data.startAngleDeg, -20))),
    endAngleDeg: Math.min(75, Math.max(-60, toNum(data.endAngleDeg, 45))),
    loadOffsetDeg: Math.min(45, Math.max(-45, toNum(data.loadOffsetDeg, 10))),
    armTareKg: Math.min(35, Math.max(0, toNum(data.armTareKg, 5))),
    pulleyRatio: toNum(data.pulleyRatio, 1) === 2 ? 2 : 1,
    camCurveFactor: Math.min(0.35, Math.max(-0.35, toNum(data.camCurveFactor, 0))),
    confidence: Math.min(100, Math.max(10, Math.round(toNum(data.confidence, 68)))),
    reasoning: String(
      data.reasoning ||
        'Stima geometrica da singola prospettiva: rifinisci i bracci di leva e gli angoli con gli slider.'
    ),
  };
}

/**
 * Simulazioni esplicite utilizzabili solo quando l'utente sceglie di testare il flusso
 * senza aver ancora configurato una API Key Gemini/OpenAI.
 */
export function getSimulatedFoodResult(): ScannedFoodResult {
  return {
    dishName: 'Pollo grigliato con riso basmati e zucchine',
    ingredients: ['Petto di pollo (180g)', 'Riso basmati cotto (200g)', 'Zucchine grigliate (120g)', 'Olio EVO (10g)'],
    portionGrams: 510,
    calories: 590,
    proteinG: 49,
    carbsG: 56,
    fatG: 14,
    confidence: 82,
    notes: 'SIMULAZIONE LOCALE: configura una API Key Gemini o OpenAI in Impostazioni per analisi reali.',
    isSimulation: true,
  };
}

export function getSimulatedMachineResult(): ScannedMachineResult {
  return {
    machineName: 'Machine Row Plate-Loaded (Simulazione)',
    matchedExerciseId: 'Seated_Cable_Rows',
    matchedExerciseName: 'Seated Cable Rows',
    resistanceType: 'plate_loaded_lever',
    loadArmM: 0.42,
    effortArmM: 0.56,
    startAngleDeg: -22,
    endAngleDeg: 44,
    loadOffsetDeg: 18,
    armTareKg: 6.5,
    pulleyRatio: 1,
    camCurveFactor: 0,
    confidence: 74,
    reasoning:
      'SIMULAZIONE LOCALE: valori stimati per leva a perno singolo. Configura la tua API Key in Impostazioni per analizzare foto reali.',
    isSimulation: true,
  };
}
