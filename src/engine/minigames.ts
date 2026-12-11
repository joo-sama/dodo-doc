/** Mini-game rules: everyone gets the same three puzzles per game each day. */
import { hashString, mulberry32, shuffle } from './random.ts';
import { daysBetween } from './dates.ts';

export const MINI_ROUNDS = 3;
/** Rounds are scored 0-100 internally, then divided by this: at most 5 seeds a round. */
export const MINI_SEED_DIVISOR = 20;

export interface MiniDay {
  date: string;
  /** Seeds per finished round. */
  scores: number[];
  done: boolean;
}

/** The day's puzzles for a game: a fixed shuffle of all items, walked through three at a time. */
export function dailyPick<T>(items: T[], game: string, date: string, start: string, n = MINI_ROUNDS): T[] {
  if (!items.length) return [];
  const perm = shuffle(items, mulberry32(hashString(`dodo-doc:mini:${game}`)));
  const day = Math.max(0, daysBetween(start, date));
  const k = (day * n) % perm.length;
  return Array.from({ length: Math.min(n, perm.length) }, (_, j) => perm[(k + j) % perm.length]);
}

/** A stable coin flip per puzzle and day (e.g. which way round a triad is asked). */
export function dailyChance(key: string, date: string): number {
  return mulberry32(hashString(`dodo-doc:mini:${key}:${date}`))();
}
