import type { SQLiteDatabase } from 'expo-sqlite';
import type { BodyMetric, PhotoPose, ProgressPhoto } from '../../../types/models';
import { createId } from '../../../utils/id';
import type { ProgressRepository } from '../types';

interface BodyMetricRow {
  id: string;
  recorded_at: string;
  weight_kg: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  hips_cm: number | null;
  shoulders_cm: number | null;
  note: string;
}

interface ProgressPhotoRow {
  id: string;
  local_uri: string;
  captured_at: string;
  imported_at: string;
  weight_kg: number | null;
  pose: PhotoPose;
  note: string;
  is_private: number;
  date_source: 'camera' | 'exif' | 'manual';
}

function mapMetric(row: BodyMetricRow): BodyMetric {
  return {
    id: row.id,
    recordedAt: row.recorded_at,
    weightKg: row.weight_kg,
    waistCm: row.waist_cm,
    chestCm: row.chest_cm,
    armCm: row.arm_cm,
    thighCm: row.thigh_cm,
    hipsCm: row.hips_cm,
    shouldersCm: row.shoulders_cm,
    note: row.note,
  };
}

function mapPhoto(row: ProgressPhotoRow): ProgressPhoto {
  return {
    id: row.id,
    localUri: row.local_uri,
    capturedAt: row.captured_at,
    importedAt: row.imported_at,
    weightKg: row.weight_kg,
    pose: row.pose,
    note: row.note,
    isPrivate: row.is_private === 1,
    dateSource: row.date_source,
  };
}

export class SqliteProgressRepository implements ProgressRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async listBodyMetrics(limit = 60): Promise<BodyMetric[]> {
    const rows = await this.db.getAllAsync<BodyMetricRow>(
      'SELECT * FROM body_metrics ORDER BY recorded_at DESC, rowid DESC LIMIT ?',
      [limit]
    );
    return rows.map(mapMetric);
  }

  async saveBodyMetric(input: Omit<BodyMetric, 'id'> & { id?: string }): Promise<BodyMetric> {
    const id = input.id ?? createId('bm');
    await this.db.runAsync(
      `INSERT OR REPLACE INTO body_metrics
        (id, recorded_at, weight_kg, waist_cm, chest_cm, arm_cm, thigh_cm, hips_cm, shoulders_cm, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.recordedAt,
        input.weightKg,
        input.waistCm,
        input.chestCm,
        input.armCm,
        input.thighCm,
        input.hipsCm,
        input.shouldersCm,
        input.note.trim(),
      ]
    );
    return { ...input, id };
  }

  async deleteBodyMetric(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM body_metrics WHERE id = ?', [id]);
  }

  async listPhotos(pose: PhotoPose | 'all' = 'all'): Promise<ProgressPhoto[]> {
    // Ordinamento rigoroso per captured_at (data reale della foto), mai per imported_at
    if (pose === 'all') {
      const rows = await this.db.getAllAsync<ProgressPhotoRow>(
        'SELECT * FROM progress_photos ORDER BY captured_at DESC, imported_at DESC'
      );
      return rows.map(mapPhoto);
    }
    const rows = await this.db.getAllAsync<ProgressPhotoRow>(
      'SELECT * FROM progress_photos WHERE pose = ? ORDER BY captured_at DESC, imported_at DESC',
      [pose]
    );
    return rows.map(mapPhoto);
  }

  async getPhotoById(id: string): Promise<ProgressPhoto | null> {
    const row = await this.db.getFirstAsync<ProgressPhotoRow>(
      'SELECT * FROM progress_photos WHERE id = ?',
      [id]
    );
    return row ? mapPhoto(row) : null;
  }

  async getLatestPhotoForPose(pose: PhotoPose): Promise<ProgressPhoto | null> {
    const row = await this.db.getFirstAsync<ProgressPhotoRow>(
      'SELECT * FROM progress_photos WHERE pose = ? ORDER BY captured_at DESC, imported_at DESC LIMIT 1',
      [pose]
    );
    return row ? mapPhoto(row) : null;
  }

  async addPhoto(input: Omit<ProgressPhoto, 'id' | 'importedAt'>): Promise<ProgressPhoto> {
    const id = createId('photo');
    const importedAt = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO progress_photos
        (id, local_uri, captured_at, imported_at, weight_kg, pose, note, is_private, date_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.localUri,
        input.capturedAt,
        importedAt,
        input.weightKg,
        input.pose,
        input.note.trim(),
        input.isPrivate ? 1 : 0,
        input.dateSource,
      ]
    );
    return {
      ...input,
      id,
      importedAt,
    };
  }

  async updatePhoto(
    id: string,
    patch: Partial<
      Pick<ProgressPhoto, 'capturedAt' | 'weightKg' | 'pose' | 'note' | 'isPrivate' | 'dateSource'>
    >
  ): Promise<ProgressPhoto> {
    const current = await this.getPhotoById(id);
    if (!current) {
      throw new Error('Foto non trovata.');
    }
    const updated: ProgressPhoto = {
      ...current,
      capturedAt: patch.capturedAt ?? current.capturedAt,
      weightKg: patch.weightKg !== undefined ? patch.weightKg : current.weightKg,
      pose: patch.pose ?? current.pose,
      note: patch.note !== undefined ? patch.note.trim() : current.note,
      isPrivate: patch.isPrivate !== undefined ? patch.isPrivate : current.isPrivate,
      dateSource: patch.dateSource ?? current.dateSource,
    };
    await this.db.runAsync(
      `UPDATE progress_photos
       SET captured_at = ?, weight_kg = ?, pose = ?, note = ?, is_private = ?, date_source = ?
       WHERE id = ?`,
      [
        updated.capturedAt,
        updated.weightKg,
        updated.pose,
        updated.note,
        updated.isPrivate ? 1 : 0,
        updated.dateSource,
        id,
      ]
    );
    return updated;
  }

  async deletePhoto(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM progress_photos WHERE id = ?', [id]);
  }
}
