import type { SyncService, SyncStatus } from './types';

/**
 * Implementazione local-first 100% offline.
 * TODO: Firebase - Collegare Firebase Auth + Firestore offline persistence
 * quando il backend gratuito verra attivato.
 */
export class LocalSyncService implements SyncService {
  private pendingChanges = 0;

  async getStatus(): Promise<SyncStatus> {
    return {
      state: 'offline_local',
      provider: 'local',
      pendingChanges: this.pendingChanges,
      lastSyncedAt: null,
      message: 'Modalita locale offline attiva. Pronto per collegamento Firebase.',
    };
  }

  async enqueueChange(_entity: string, _entityId: string, _operation: 'upsert' | 'delete'): Promise<void> {
    // TODO: Firebase - Scrivere su coda di sincronizzazione locale verso Firestore
    this.pendingChanges += 1;
  }

  async syncNow(): Promise<SyncStatus> {
    // TODO: Firebase - Eseguire push/pull incrementale su Firestore e Firebase Storage
    return this.getStatus();
  }
}
