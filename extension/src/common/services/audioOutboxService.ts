import { AudioOutboxEntry } from "../types/outbox.ts";

// Audio outbox (D9): raw, not-yet-uploaded recording bytes. IndexedDB, not
// chrome.storage — chrome.storage.local has no practical room for
// megabytes of audio. Scaffolded ahead of task 13's recorder, which is the
// first producer; task 14's attach-to-note flow and this outbox's own
// flush (once built) are the consumers.
const DB_NAME = "hover-translate-audio-outbox";
const DB_VERSION = 1;
const STORE_NAME = "entries";

export class AudioOutboxService {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    return this.dbPromise;
  }

  public async add(entry: AudioOutboxEntry): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async get(id: string): Promise<AudioOutboxEntry | undefined> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).get(id);
      request.onsuccess = () => resolve(request.result as AudioOutboxEntry | undefined);
      request.onerror = () => reject(request.error);
    });
  }

  public async getAll(): Promise<AudioOutboxEntry[]> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result as AudioOutboxEntry[]);
      request.onerror = () => reject(request.error);
    });
  }

  public async remove(id: string): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
