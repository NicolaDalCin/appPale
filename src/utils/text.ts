/**
 * Deduplica segmenti di testo identici separati da `|` preservando l'ordine originale.
 */
export function deduplicateNoteSegments(raw?: string | null): string {
  if (!raw) return '';
  const parts = raw
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(part);
    }
  }
  return unique.join(' | ');
}
