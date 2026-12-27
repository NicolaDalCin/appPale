import * as FileSystem from 'expo-file-system/legacy';
import type { MediaStorageProvider } from './types';

const PHOTOS_DIR = `${FileSystem.documentDirectory ?? ''}irontrack/photos/`;

/**
 * Storage locale per le foto progresso e scansioni.
 * TODO: Firebase Storage - Sostituire con upload su bucket Firebase Storage
 * restituendo downloadURL quando verra abilitato il backend.
 */
export class LocalMediaStorage implements MediaStorageProvider {
  private async ensureDir(): Promise<void> {
    if (!FileSystem.documentDirectory) return;
    const info = await FileSystem.getInfoAsync(PHOTOS_DIR);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(PHOTOS_DIR, { intermediates: true });
    }
  }

  async savePhoto(sourceUri: string, photoId: string): Promise<string> {
    await this.ensureDir();
    const extMatch = /\.([a-zA-Z0-9]+)(?:\?.*)?$/.exec(sourceUri);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const dest = `${PHOTOS_DIR}${photoId}.${ext === 'png' ? 'png' : 'jpg'}`;
    if (sourceUri === dest) return dest;
    await FileSystem.copyAsync({ from: sourceUri, to: dest });
    return dest;
  }

  async deletePhoto(localUri: string): Promise<void> {
    if (!localUri || !localUri.startsWith(FileSystem.documentDirectory ?? 'file:///nonexistent')) {
      return;
    }
    const info = await FileSystem.getInfoAsync(localUri);
    if (info.exists) {
      await FileSystem.deleteAsync(localUri, { idempotent: true });
    }
  }

  async readAsBase64(uri: string): Promise<string> {
    return FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }
}
