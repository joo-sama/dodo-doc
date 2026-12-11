/**
 * Minimal IndexedDB wrapper with a localStorage fallback (used when
 * IndexedDB is unavailable, e.g. some private-browsing modes).
 *
 * Stores:
 *  - kv:    named blobs (dailySets, notebook, customQuestions, srs, meta)
 *  - games: completed game records, keyed by id (written incrementally)
 */
import { APP } from '../config.ts';

const DB_NAME = `${APP.storageKey}-db`;
const DB_VERSION = 1;

export interface Store {
  getKV<T>(key: string): Promise<T | undefined>;
  setKV(key: string, value: unknown): Promise<void>;
  deleteKV(key: string): Promise<void>;
  allGames<T>(): Promise<T[]>;
  putGame(game: { id: string }): Promise<void>;
  deleteGame(id: string): Promise<void>;
  clearGames(): Promise<void>;
  clearAll(): Promise<void>;
  kind: 'indexeddb' | 'localstorage';
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      // Additive upgrades only: never delete user stores.
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
}

class IDBStore implements Store {
  kind = 'indexeddb' as const;
  constructor(private db: IDBDatabase) {}
  private tx(store: string, mode: IDBTransactionMode) {
    return this.db.transaction(store, mode).objectStore(store);
  }
  async getKV<T>(key: string) {
    return (await req(this.tx('kv', 'readonly').get(key))) as T | undefined;
  }
  async setKV(key: string, value: unknown) {
    await req(this.tx('kv', 'readwrite').put(value, key));
  }
  async deleteKV(key: string) {
    await req(this.tx('kv', 'readwrite').delete(key));
  }
  async allGames<T>() {
    return (await req(this.tx('games', 'readonly').getAll())) as T[];
  }
  async putGame(game: { id: string }) {
    await req(this.tx('games', 'readwrite').put(game));
  }
  async deleteGame(id: string) {
    await req(this.tx('games', 'readwrite').delete(id));
  }
  async clearGames() {
    await req(this.tx('games', 'readwrite').clear());
  }
  async clearAll() {
    await req(this.tx('games', 'readwrite').clear());
    await req(this.tx('kv', 'readwrite').clear());
  }
}

class LocalStore implements Store {
  kind = 'localstorage' as const;
  private k(key: string) {
    return `${APP.storageKey}:kv:${key}`;
  }
  async getKV<T>(key: string) {
    const v = localStorage.getItem(this.k(key));
    return v == null ? undefined : (JSON.parse(v) as T);
  }
  async setKV(key: string, value: unknown) {
    localStorage.setItem(this.k(key), JSON.stringify(value));
  }
  async deleteKV(key: string) {
    localStorage.removeItem(this.k(key));
  }
  async allGames<T>() {
    return ((await this.getKV<T[]>('__games')) ?? []) as T[];
  }
  async putGame(game: { id: string }) {
    const all = await this.allGames<{ id: string }>();
    const i = all.findIndex((g) => g.id === game.id);
    if (i >= 0) all[i] = game;
    else all.push(game);
    await this.setKV('__games', all);
  }
  async deleteGame(id: string) {
    await this.setKV('__games', (await this.allGames<{ id: string }>()).filter((g) => g.id !== id));
  }
  async clearGames() {
    await this.setKV('__games', []);
  }
  async clearAll() {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(`${APP.storageKey}:kv:`))
      .forEach((k) => localStorage.removeItem(k));
  }
}

let storePromise: Promise<Store> | null = null;

export function getStore(): Promise<Store> {
  if (!storePromise) {
    storePromise = (async () => {
      try {
        if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
        return new IDBStore(await openDB());
      } catch {
        return new LocalStore();
      }
    })();
  }
  return storePromise;
}

/** Ask the browser not to evict our data (best effort, mainly Chrome/Android). */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return false;
}

/** Reset the cached connection (tests). */
export function _resetStoreForTests() {
  storePromise = null;
}
