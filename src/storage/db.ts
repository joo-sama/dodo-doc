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

/** Settle within ms, or reject: Safari can leave IndexedDB requests hanging after a tab sleeps. */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('storage timed out')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

const FALLBACK_GAMES = `${APP.storageKey}:fallbackGames`;

function fallbackGames(): { id: string }[] {
  try { return JSON.parse(localStorage.getItem(FALLBACK_GAMES) ?? '[]'); } catch { return []; }
}

class IDBStore implements Store {
  kind = 'indexeddb' as const;
  constructor(private db: IDBDatabase) {
    this.watch(db);
  }
  private watch(db: IDBDatabase) {
    db.onversionchange = () => db.close();
  }
  private tx(store: string, mode: IDBTransactionMode) {
    return this.db.transaction(store, mode).objectStore(store);
  }
  /** Run one request; if the connection was closed (iOS does this), reopen once and retry. */
  private async run<T>(make: () => IDBRequest<T>): Promise<T> {
    try {
      return await within(req(make()), 5000);
    } catch {
      this.db = await within(openDB(), 5000);
      this.watch(this.db);
      return await within(req(make()), 5000);
    }
  }
  async getKV<T>(key: string) {
    return (await this.run(() => this.tx('kv', 'readonly').get(key))) as T | undefined;
  }
  async setKV(key: string, value: unknown) {
    await this.run(() => this.tx('kv', 'readwrite').put(value, key));
  }
  async deleteKV(key: string) {
    await this.run(() => this.tx('kv', 'readwrite').delete(key));
  }
  async allGames<T>() {
    const stored = (await this.run(() => this.tx('games', 'readonly').getAll())) as { id: string }[];
    // Games that could only be saved to the fallback: move them into IndexedDB.
    const extra = fallbackGames().filter((g) => !stored.some((s) => s.id === g.id));
    if (extra.length) {
      try {
        for (const g of extra) await this.run(() => this.tx('games', 'readwrite').put(g));
        localStorage.removeItem(FALLBACK_GAMES);
      } catch { /* keep them in the fallback for next time */ }
    }
    return [...stored, ...extra] as T[];
  }
  async putGame(game: { id: string }) {
    // Never lose a finished game: keep a copy in localStorage (instant) until IndexedDB confirms.
    const keep = (list: { id: string }[]) => {
      try {
        if (list.length) localStorage.setItem(FALLBACK_GAMES, JSON.stringify(list));
        else localStorage.removeItem(FALLBACK_GAMES);
      } catch { /* storage full or blocked */ }
    };
    keep([...fallbackGames().filter((g) => g.id !== game.id), game]);
    try {
      await this.run(() => this.tx('games', 'readwrite').put(game));
      keep(fallbackGames().filter((g) => g.id !== game.id));
    } catch (e) {
      console.error('IndexedDB save failed, kept in fallback', e);
    }
  }
  async deleteGame(id: string) {
    await this.run(() => this.tx('games', 'readwrite').delete(id));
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
