import type { SQLiteDatabase } from 'expo-sqlite';
import type { UserProfile } from '../../../types/models';
import type { ProfileRepository } from '../types';

interface ProfileRow {
  id: string;
  display_name: string;
  username: string;
  friend_code: string;
  goal_calories: number;
  goal_protein_g: number;
  goal_carbs_g: number;
  goal_fat_g: number;
  share_workouts: number;
  share_nutrition: number;
  share_progress_photos: number;
  created_at: string;
}

function mapProfile(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    username: row.username,
    friendCode: row.friend_code,
    goals: {
      calories: row.goal_calories,
      proteinG: row.goal_protein_g,
      carbsG: row.goal_carbs_g,
      fatG: row.goal_fat_g,
    },
    privacy: {
      shareWorkouts: row.share_workouts === 1,
      shareNutrition: row.share_nutrition === 1,
      shareProgressPhotos: row.share_progress_photos === 1,
    },
    createdAt: row.created_at,
  };
}

export class SqliteProfileRepository implements ProfileRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async getProfile(): Promise<UserProfile> {
    const row = await this.db.getFirstAsync<ProfileRow>(
      "SELECT * FROM user_profile WHERE id = 'local_user'"
    );
    if (!row) {
      throw new Error('Profilo locale non inizializzato.');
    }
    return mapProfile(row);
  }

  async updateProfile(
    patch: Partial<Pick<UserProfile, 'displayName' | 'username'>>
  ): Promise<UserProfile> {
    const current = await this.getProfile();
    const displayName = patch.displayName?.trim() || current.displayName;
    const username =
      patch.username
        ?.trim()
        .replace(/^@+/, '')
        .replace(/[^a-zA-Z0-9_.-]/g, '')
        .toLowerCase() || current.username;

    await this.db.runAsync(
      "UPDATE user_profile SET display_name = ?, username = ? WHERE id = 'local_user'",
      [displayName, username]
    );
    return {
      ...current,
      displayName,
      username,
    };
  }
}
