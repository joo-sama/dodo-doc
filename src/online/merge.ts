/**
 * Merging progress from two places (this browser and the account), used the
 * first time a guest logs in on a device. Nothing is ever dropped: games and
 * notebook entries are combined, and for everything else the more advanced
 * value wins. Pure, so it is unit-tested.
 */
import type { GameRecord } from '../engine/game.ts';
import type { SrsItem } from '../engine/srs.ts';
import type { Meta, NotebookEntry, UserData } from '../storage/model.ts';
import type { Question } from '../engine/types.ts';
import { EMPTY_AVIARY } from '../engine/aviary.ts';

export type SyncedKey = 'dailySets' | 'notebook' | 'customQuestions' | 'srs' | 'meta';
export const SYNCED_KEYS: SyncedKey[] = ['dailySets', 'notebook', 'customQuestions', 'srs', 'meta'];

const byId = <T extends { id: string }>(a: T[], b: T[], pick: (x: T, y: T) => T): T[] => {
  const m = new Map<string, T>();
  for (const x of a) m.set(x.id, x);
  for (const y of b) {
    const x = m.get(y.id);
    m.set(y.id, x ? pick(x, y) : y);
  }
  return [...m.values()];
};

export function mergeGames(a: GameRecord[], b: GameRecord[]): GameRecord[] {
  return byId(a, b, (x, y) => ((y.finishedAt ?? 0) > (x.finishedAt ?? 0) ? y : x)).sort((x, y) => x.createdAt - y.createdAt);
}

/** Two official dailies for the same date (one per device): keep the earlier one. */
export function dedupeOfficialDailies(games: GameRecord[]): { games: GameRecord[]; dropped: string[] } {
  const firstByDate = new Map<string, GameRecord>();
  for (const g of games) {
    if (g.config.mode !== 'daily' || !g.config.official || !g.config.date) continue;
    const cur = firstByDate.get(g.config.date);
    if (!cur || g.createdAt < cur.createdAt) firstByDate.set(g.config.date, g);
  }
  const dropped: string[] = [];
  const out = games.map((g) => {
    if (g.config.mode === 'daily' && g.config.official && g.config.date && firstByDate.get(g.config.date) !== g) {
      dropped.push(g.id);
      return { ...g, config: { ...g.config, official: false, label: 'Daily Challenge (practice replay)' } };
    }
    return g;
  });
  return { games: out, dropped };
}

export function mergeNotebook(a: NotebookEntry[], b: NotebookEntry[]): NotebookEntry[] {
  const t = (n: NotebookEntry) => n.updatedAt ?? n.createdAt;
  return byId(a, b, (x, y) => (t(y) > t(x) ? y : x)).sort((x, y) => y.createdAt - x.createdAt);
}

export function mergeSrs(a: Record<string, SrsItem>, b: Record<string, SrsItem>): Record<string, SrsItem> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.lastSeen > out[k].lastSeen) out[k] = v;
  return out;
}

/** Sets already in `a` are kept: they may have been played already. */
export function mergeDailySets(a: Record<string, string[]>, b: Record<string, string[]>): Record<string, string[]> {
  return { ...b, ...a };
}

export function mergeCustomQuestions(a: Question[], b: Question[]): Question[] {
  return byId(b, a, (_x, y) => y);
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

export function mergeMeta(a: Meta, b: Meta): Meta {
  const mg: NonNullable<Meta['minigames']> = { ...(b.minigames ?? {}) };
  for (const [k, v] of Object.entries(a.minigames ?? {})) {
    const w = mg[k];
    // Today's progress: the later day wins, then the one with more rounds played.
    const day = !v.day ? w?.day : !w?.day ? v.day : v.day.date !== w.day.date ? (v.day.date > w.day.date ? v.day : w.day) : v.day.scores.length >= w.day.scores.length ? v.day : w.day;
    mg[k] = w ? { played: Math.max(v.played, w.played), best: Math.max(v.best, w.best), total: Math.max(v.total, w.total), lastPlayed: Math.max(v.lastPlayed, w.lastPlayed), ...(day ? { day } : {}) } : v;
  }
  const av = { ...EMPTY_AVIARY, ...(a.aviary ?? {}) };
  const bv = { ...EMPTY_AVIARY, ...(b.aviary ?? {}) };
  const firstCures = [av.firstCureAt, bv.firstCureAt].filter((x): x is number => x != null);
  return {
    ...b,
    ...a,
    firstLaunch: Math.min(a.firstLaunch ?? Infinity, b.firstLaunch ?? Infinity),
    lastBackupAt: Math.max(a.lastBackupAt ?? 0, b.lastBackupAt ?? 0) || undefined,
    seenAchievements: uniq([...(a.seenAchievements ?? []), ...(b.seenAchievements ?? [])]),
    minigames: mg,
    aviary: {
      cured: uniq([...av.cured, ...bv.cured]).sort(),
      seen: uniq([...av.seen, ...bv.seen]),
      calls: Math.max(av.calls, bv.calls),
      cures: Math.max(av.cures, bv.cures),
      fed: Math.max(av.fed, bv.fed),
      firstCureAt: firstCures.length ? Math.min(...firstCures) : undefined,
    },
  };
}

/** Merge this browser's data (`local`) with the account's (`remote`). */
export function mergeUserData(local: UserData, remote: Partial<UserData>): UserData {
  const games = dedupeOfficialDailies(mergeGames(local.games, remote.games ?? [])).games;
  return {
    ...local,
    games,
    dailySets: mergeDailySets(local.dailySets, remote.dailySets ?? {}),
    notebook: mergeNotebook(local.notebook, remote.notebook ?? []),
    customQuestions: mergeCustomQuestions(local.customQuestions, remote.customQuestions ?? []),
    srs: mergeSrs(local.srs, remote.srs ?? {}),
    meta: remote.meta ? mergeMeta(local.meta, remote.meta) : local.meta,
  };
}

/** Stable comparison for deciding what needs uploading. */
export function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
