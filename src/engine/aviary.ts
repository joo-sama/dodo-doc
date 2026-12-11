/** Aviary rules. */

/** Stored aviary counters. cured/seen/calls/cures are left over from the old vet visits and kept so saved data still loads. */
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

/** Only the official daily, played on its own day, adds a bird to the aviary. */
export function countsForAviary(g: { config: { official?: boolean }; summary: { animal?: string | null } }): boolean {
  return !!g.config.official && !!g.summary.animal;
}
