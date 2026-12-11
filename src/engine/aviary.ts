/** Aviary rules: which bird (if any) is unwell today. Pure and deterministic per date. */
import type { AnimalId } from './scoring.ts';
import { hashString, mulberry32 } from './random.ts';

/** Roughly how often one of your birds is unwell on a given day. */
export const SICK_CHANCE = 0.4;

export interface AviaryState {
  /** Dates (yyyy-mm-dd) on which the sick bird was cured. */
  cured: string[];
  /** Vet case ids already shown, so cases don't repeat until all are used. */
  seen: string[];
  calls: number;
  cures: number;
  fed: number;
  firstCureAt?: number;
}

export const EMPTY_AVIARY: AviaryState = { cured: [], seen: [], calls: 0, cures: 0, fed: 0 };

export function sickBirdFor(date: string, owned: AnimalId[]): AnimalId | null {
  if (!owned.length) return null;
  const rnd = mulberry32(hashString(`dodo-doc:sick:${date}`));
  if (rnd() >= SICK_CHANCE) return null;
  return owned[Math.floor(rnd() * owned.length)];
}

/** Pick the next vet case: random among unseen, recycling once all have been seen. */
export function nextVetCase<T extends { id: string }>(cases: T[], seen: string[], rnd: () => number = Math.random): T | null {
  if (!cases.length) return null;
  const seenSet = new Set(seen);
  const pool = cases.filter((c) => !seenSet.has(c.id));
  const from = pool.length ? pool : cases;
  return from[Math.floor(rnd() * from.length)];
}

/** Only the official daily, played on its own day, adds a bird to the aviary. */
export function countsForAviary(g: { config: { official?: boolean }; summary: { animal?: string | null } }): boolean {
  return !!g.config.official && !!g.summary.animal;
}
