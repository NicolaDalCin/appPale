const MONTHS_IT = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateString(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseLocalDateString(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    return new Date(year, month, day, 12, 0, 0, 0);
  }
  const fallback = new Date(dateStr);
  return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}

export function isValidDateString(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(year, month - 1, day, 12, 0, 0, 0);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

/**
 * Estrae la data reale dello scatto dai metadati EXIF di ImagePicker (`exif: true`).
 * Supporta formato EXIF standard "YYYY:MM:DD HH:mm:ss", varianti con "-" o "/", e ISO.
 */
export function extractDateFromExif(
  exif?: Record<string, unknown> | null
): { dateString: string; rawValue: string } | null {
  if (!exif || typeof exif !== 'object') return null;

  const candidateKeys = [
    'DateTimeOriginal',
    'DateTimeDigitized',
    'DateTime',
    'CreateDate',
    'ModifyDate',
  ];

  for (const key of candidateKeys) {
    const raw = exif[key];
    if (typeof raw !== 'string' || raw.trim().length < 10) continue;
    const parsed = parseExifDateString(raw);
    if (parsed) {
      return { dateString: parsed, rawValue: raw };
    }
  }
  return null;
}

export function parseExifDateString(raw: string): string | null {
  const cleaned = raw.trim();
  const match = /^(\d{4})[:\-/](\d{2})[:\-/](\d{2})/.exec(cleaned);
  if (!match) return null;
  const candidate = `${match[1]}-${match[2]}-${match[3]}`;
  return isValidDateString(candidate) ? candidate : null;
}

export function formatItalianDate(dateStr: string): string {
  const d = parseLocalDateString(dateStr);
  return `${d.getDate()} ${MONTHS_IT[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShortDate(dateStr: string): string {
  const d = parseLocalDateString(dateStr);
  return `${d.getDate()} ${MONTHS_IT[d.getMonth()]}`;
}

export function shiftLocalDate(dateStr: string, deltaDays: number): string {
  const d = parseLocalDateString(dateStr);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateString(d);
}

export function daysBetween(startDateStr: string, endDateStr: string): number {
  const a = parseLocalDateString(startDateStr);
  const b = parseLocalDateString(endDateStr);
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function sortPhotosByCapturedDate<T extends { capturedAt: string; importedAt?: string }>(
  photos: T[],
  direction: 'asc' | 'desc' = 'desc'
): T[] {
  return [...photos].sort((a, b) => {
    const cmp = a.capturedAt.localeCompare(b.capturedAt);
    if (cmp !== 0) {
      return direction === 'asc' ? cmp : -cmp;
    }
    const impA = a.importedAt ?? '';
    const impB = b.importedAt ?? '';
    return direction === 'asc' ? impA.localeCompare(impB) : impB.localeCompare(impA);
  });
}

export function formatDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${pad2(mins)}:${pad2(secs)}`;
  }
  return `${pad2(mins)}:${pad2(secs)}`;
}

export function formatDurationHuman(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  if (hrs > 0) {
    return `${hrs}h ${mins}min`;
  }
  return `${Math.max(1, mins)}min`;
}

export function formatRelativeItalianDate(isoOrDate: string, now: Date = new Date()): string {
  const target = parseLocalDateString(isoOrDate.slice(0, 10));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Oggi';
  if (diffDays === 1) return 'Ieri';
  if (diffDays > 1 && diffDays < 7) return `${diffDays} giorni fa`;
  if (diffDays >= 7 && diffDays < 14) return '1 settimana fa';
  if (diffDays >= 14 && diffDays < 30) return `${Math.floor(diffDays / 7)} settimane fa`;
  return formatItalianDate(isoOrDate.slice(0, 10));
}
