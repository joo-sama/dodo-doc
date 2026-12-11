/**
 * Background upload of progress to the player's account.
 *
 * The app keeps using IndexedDB exactly as before; this module is told about
 * every change (noteKV / noteGame / noteDeletedGames) and uploads it a moment
 * later. When nobody is logged in it ignores everything.
 */
import type { GameRecord } from '../engine/game.ts';
import { supabase } from './client.ts';

export type RemoteKey = 'dailySets' | 'notebook' | 'customQuestions' | 'srs' | 'meta' | 'settings';
export type SyncStatus = 'off' | 'synced' | 'saving' | 'error';

export interface RemoteSnapshot {
  kv: Partial<Record<RemoteKey, { value: unknown; updatedAt: string }>>;
  games: GameRecord[];
}

const OWNER_KEY = 'medsafari:syncUser';
const knownKey = (uid: string) => `medsafari:sync:${uid}:known`;

/** Which account the progress in this browser belongs to (null = guest). */
export function localOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}
export function setLocalOwner(uid: string | null) {
  try {
    if (uid) localStorage.setItem(OWNER_KEY, uid);
    else localStorage.removeItem(OWNER_KEY);
  } catch {
    /* ignore */
  }
}

class SyncEngine {
  userId: string | null = null;
  status: SyncStatus = 'off';
  lastError: string | null = null;
  private dirtyKV = new Map<RemoteKey, unknown>();
  private dirtyGames = new Map<string, GameRecord>();
  private deletedGames = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private flushing: Promise<boolean> | null = null;
  private listeners = new Set<() => void>();

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  private set(status: SyncStatus, error: string | null = null) {
    this.status = status;
    this.lastError = error;
    this.listeners.forEach((f) => f());
  }

  start(uid: string) {
    this.userId = uid;
    this.set(this.pending ? 'saving' : 'synced');
  }
  stop() {
    this.userId = null;
    this.dirtyKV.clear();
    this.dirtyGames.clear();
    this.deletedGames.clear();
    clearTimeout(this.timer);
    this.set('off');
  }

  get pending(): boolean {
    return this.dirtyKV.size + this.dirtyGames.size + this.deletedGames.size > 0;
  }
  isDirty(key: RemoteKey) {
    return this.dirtyKV.has(key);
  }

  noteKV(key: RemoteKey, value: unknown) {
    if (!this.userId) return;
    this.dirtyKV.set(key, value);
    this.schedule();
  }
  noteGame(rec: GameRecord) {
    if (!this.userId) return;
    this.deletedGames.delete(rec.id);
    this.dirtyGames.set(rec.id, rec);
    this.schedule();
  }
  noteDeletedGames(ids: string[]) {
    if (!this.userId || !ids.length) return;
    for (const id of ids) {
      this.dirtyGames.delete(id);
      this.deletedGames.add(id);
    }
    this.schedule();
  }

  private schedule(ms = 1500) {
    clearTimeout(this.timer);
    this.set('saving');
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** Upload everything pending now. Resolves true when all of it was saved. */
  flush(): Promise<boolean> {
    if (this.flushing) return this.flushing.then(() => (this.pending ? this.flush() : true));
    clearTimeout(this.timer);
    this.flushing = this.doFlush().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async doFlush(): Promise<boolean> {
    const uid = this.userId;
    if (!uid || !this.pending) {
      if (uid) this.set('synced');
      return true;
    }
    const kv = new Map(this.dirtyKV);
    const games = new Map(this.dirtyGames);
    const deleted = new Set(this.deletedGames);
    this.dirtyKV.clear();
    this.dirtyGames.clear();
    this.deletedGames.clear();
    const db = supabase();
    try {
      if (kv.size) {
        const now = new Date().toISOString();
        const { data, error } = await db
          .from('user_kv')
          .upsert([...kv].map(([key, value]) => ({ user_id: uid, key, value, updated_at: now })))
          .select('key, updated_at');
        if (error) throw error;
        const known = readKnown(uid);
        for (const r of data ?? []) known[r.key as RemoteKey] = r.updated_at;
        writeKnown(uid, known);
      }
      const list = [...games.values()];
      for (let i = 0; i < list.length; i += 50) {
        const { error } = await db
          .from('user_games')
          .upsert(list.slice(i, i + 50).map((g) => ({ user_id: uid, id: g.id, record: g, updated_at: new Date().toISOString() })));
        if (error) throw error;
      }
      if (deleted.size) {
        const ids = [...deleted];
        for (let i = 0; i < ids.length; i += 100) {
          const { error } = await db.from('user_games').delete().eq('user_id', uid).in('id', ids.slice(i, i + 100));
          if (error) throw error;
        }
      }
      if (this.userId !== uid) return true;
      this.set(this.pending ? 'saving' : 'synced');
      if (this.pending) this.schedule(300);
      return true;
    } catch (e) {
      // Put everything back (newer notes win) and retry later.
      if (this.userId === uid) {
        for (const [k, v] of kv) if (!this.dirtyKV.has(k)) this.dirtyKV.set(k, v);
        for (const [k, v] of games) if (!this.dirtyGames.has(k) && !this.deletedGames.has(k)) this.dirtyGames.set(k, v);
        for (const id of deleted) if (!this.dirtyGames.has(id)) this.deletedGames.add(id);
        this.set('error', (e as Error)?.message ?? String(e));
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.flush(), 20000);
      }
      return false;
    }
  }

  /** Download everything in the account. */
  async pull(uid: string): Promise<RemoteSnapshot> {
    const db = supabase();
    const kvRes = await db.from('user_kv').select('key, value, updated_at').eq('user_id', uid);
    if (kvRes.error) throw kvRes.error;
    const kv: RemoteSnapshot['kv'] = {};
    for (const r of kvRes.data ?? []) kv[r.key as RemoteKey] = { value: r.value, updatedAt: r.updated_at };
    const games: GameRecord[] = [];
    for (let from = 0; ; from += 1000) {
      const res = await db.from('user_games').select('record').eq('user_id', uid).order('id').range(from, from + 999);
      if (res.error) throw res.error;
      games.push(...(res.data ?? []).map((r) => r.record as GameRecord));
      if ((res.data ?? []).length < 1000) break;
    }
    return { kv, games };
  }

  known(uid: string) {
    return readKnown(uid);
  }
  setKnown(uid: string, key: RemoteKey, at: string) {
    const k = readKnown(uid);
    k[key] = at;
    writeKnown(uid, k);
  }
}

function readKnown(uid: string): Partial<Record<RemoteKey, string>> {
  try {
    return JSON.parse(localStorage.getItem(knownKey(uid)) ?? '{}');
  } catch {
    return {};
  }
}
function writeKnown(uid: string, k: Partial<Record<RemoteKey, string>>) {
  try {
    localStorage.setItem(knownKey(uid), JSON.stringify(k));
  } catch {
    /* ignore */
  }
}

export const sync = new SyncEngine();
