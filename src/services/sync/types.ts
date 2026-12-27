export type SyncState = 'offline_local' | 'syncing' | 'synced' | 'error';

export interface SyncStatus {
  state: SyncState;
  provider: 'local' | 'firebase';
  pendingChanges: number;
  lastSyncedAt: string | null;
  message: string;
}

export interface SyncService {
  getStatus(): Promise<SyncStatus>;
  enqueueChange(entity: string, entityId: string, operation: 'upsert' | 'delete'): Promise<void>;
  syncNow(): Promise<SyncStatus>;
}
