import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  FriendRelation,
  FriendStatus,
  PrivacySettings,
  SocialFeedItem,
} from '../../types/models';
import { createId, generateFriendCode } from '../../utils/id';
import type { SocialRepository } from './types';

interface FriendRow {
  id: string;
  username: string;
  display_name: string;
  friend_code: string;
  status: FriendStatus;
  direction: 'incoming' | 'outgoing';
  shares_workouts: number;
  shares_nutrition: number;
  shares_photos: number;
  updated_at: string;
}

interface FeedRow {
  id: string;
  friend_id: string;
  friend_name: string;
  friend_username: string;
  item_type: 'workout' | 'nutrition' | 'photo';
  title: string;
  summary: string;
  meta_value: string;
  photo_preview_color: string | null;
  created_at: string;
}

function mapFriend(row: FriendRow): FriendRelation {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    friendCode: row.friend_code,
    status: row.status,
    direction: row.direction,
    sharesWorkouts: row.shares_workouts === 1,
    sharesNutrition: row.shares_nutrition === 1,
    sharesPhotos: row.shares_photos === 1,
    updatedAt: row.updated_at,
  };
}

/**
 * Repository amici locale (persistito in SQLite per demo/sviluppo offline).
 * TODO: Firebase - Sostituire con FirebaseSocialRepository (Auth + Firestore)
 * mantenendo la stessa interfaccia `SocialRepository`.
 */
export class LocalSocialRepository implements SocialRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async getPrivacySettings(): Promise<PrivacySettings> {
    const row = await this.db.getFirstAsync<{
      share_workouts: number;
      share_nutrition: number;
      share_progress_photos: number;
    }>(
      "SELECT share_workouts, share_nutrition, share_progress_photos FROM user_profile WHERE id = 'local_user'"
    );
    return {
      shareWorkouts: row?.share_workouts === 1,
      shareNutrition: row?.share_nutrition === 1,
      shareProgressPhotos: row?.share_progress_photos === 1,
    };
  }

  async updatePrivacySettings(patch: Partial<PrivacySettings>): Promise<PrivacySettings> {
    // TODO: Firebase - Aggiornare documento privacy utente in Firestore users/{uid}/settings/privacy
    const current = await this.getPrivacySettings();
    const next: PrivacySettings = {
      shareWorkouts: patch.shareWorkouts ?? current.shareWorkouts,
      shareNutrition: patch.shareNutrition ?? current.shareNutrition,
      shareProgressPhotos: patch.shareProgressPhotos ?? current.shareProgressPhotos,
    };
    await this.db.runAsync(
      `UPDATE user_profile
       SET share_workouts = ?, share_nutrition = ?, share_progress_photos = ?
       WHERE id = 'local_user'`,
      [next.shareWorkouts ? 1 : 0, next.shareNutrition ? 1 : 0, next.shareProgressPhotos ? 1 : 0]
    );
    return next;
  }

  async listFriends(): Promise<FriendRelation[]> {
    // TODO: Firebase - Leggere sub-collection users/{uid}/friends filtrata per stato
    const rows = await this.db.getAllAsync<FriendRow>(
      'SELECT * FROM friends ORDER BY CASE status WHEN \'pending\' THEN 0 WHEN \'accepted\' THEN 1 ELSE 2 END, updated_at DESC'
    );
    return rows.map(mapFriend);
  }

  async sendFriendRequest(identifier: string): Promise<FriendRelation> {
    // TODO: Firebase - Cercare utente tramite friendCode o @username e creare richiesta su Firestore
    const cleaned = identifier.trim().replace(/^@+/, '');
    if (!cleaned) {
      throw new Error('Inserisci un @username o un codice amico valido.');
    }
    const isCode = /^IRON-[A-Z0-9]{4}$/i.test(cleaned);
    const id = createId('fr');
    const now = new Date().toISOString();
    const relation: FriendRelation = {
      id,
      username: isCode ? `atleta_${cleaned.slice(-4).toLowerCase()}` : cleaned.toLowerCase(),
      displayName: isCode ? `Atleta ${cleaned.toUpperCase()}` : cleaned,
      friendCode: isCode ? cleaned.toUpperCase() : generateFriendCode(),
      status: 'pending',
      direction: 'outgoing',
      sharesWorkouts: false,
      sharesNutrition: false,
      sharesPhotos: false,
      updatedAt: now,
    };

    await this.db.runAsync(
      `INSERT INTO friends
        (id, username, display_name, friend_code, status, direction, shares_workouts, shares_nutrition, shares_photos, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?)`,
      [
        relation.id,
        relation.username,
        relation.displayName,
        relation.friendCode,
        relation.status,
        relation.direction,
        relation.updatedAt,
      ]
    );
    return relation;
  }

  async updateFriendStatus(friendId: string, status: FriendStatus): Promise<FriendRelation> {
    // TODO: Firebase - Aggiornare bilateralmente stato amicizia tramite Cloud Function o Firestore batch
    const now = new Date().toISOString();
    await this.db.runAsync(
      'UPDATE friends SET status = ?, updated_at = ? WHERE id = ?',
      [status, now, friendId]
    );
    const row = await this.db.getFirstAsync<FriendRow>('SELECT * FROM friends WHERE id = ?', [
      friendId,
    ]);
    if (!row) {
      throw new Error('Amico non trovato.');
    }
    return mapFriend(row);
  }

  async removeFriend(friendId: string): Promise<void> {
    await this.db.runAsync('DELETE FROM friends WHERE id = ?', [friendId]);
  }

  async getFeed(): Promise<SocialFeedItem[]> {
    // TODO: Firebase - Query Firestore feed amici autorizzati in base ai flag shares_*
    const rows = await this.db.getAllAsync<FeedRow>(
      `SELECT f.*
       FROM social_feed f
       JOIN friends fr ON fr.id = f.friend_id
       WHERE fr.status = 'accepted'
         AND (
           (f.item_type = 'workout' AND fr.shares_workouts = 1)
           OR (f.item_type = 'nutrition' AND fr.shares_nutrition = 1)
           OR (f.item_type = 'photo' AND fr.shares_photos = 1)
         )
       ORDER BY f.created_at DESC`
    );
    return rows.map((r) => ({
      id: r.id,
      friendId: r.friend_id,
      friendName: r.friend_name,
      friendUsername: r.friend_username,
      type: r.item_type,
      title: r.title,
      summary: r.summary,
      metaValue: r.meta_value,
      photoPreviewColor: r.photo_preview_color ?? undefined,
      createdAt: r.created_at,
    }));
  }
}
