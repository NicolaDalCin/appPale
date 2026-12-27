import type {
  FriendRelation,
  FriendStatus,
  PrivacySettings,
  SocialFeedItem,
} from '../../types/models';

/**
 * Interfaccia astrazione social/amici.
 * TODO: Firebase - Implementare FirebaseSocialRepository su Auth + Firestore
 * con security rules basate sullo stato `accepted` e sui 3 flag privacy.
 */
export interface SocialRepository {
  getPrivacySettings(): Promise<PrivacySettings>;
  updatePrivacySettings(patch: Partial<PrivacySettings>): Promise<PrivacySettings>;
  listFriends(): Promise<FriendRelation[]>;
  sendFriendRequest(identifier: string): Promise<FriendRelation>;
  updateFriendStatus(friendId: string, status: FriendStatus): Promise<FriendRelation>;
  removeFriend(friendId: string): Promise<void>;
  getFeed(): Promise<SocialFeedItem[]>;
}
