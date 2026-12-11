import { describe, expect, it } from 'vitest';
import { countsForAviary } from '../src/engine/aviary.ts';
import { oldestPlayable, PAST_DAYS } from '../src/ui/launch.ts';
import { APP } from '../src/config.ts';
import { addDays } from '../src/engine/dates.ts';

describe('aviary rule', () => {
  it('only the official daily, played on the day, adds a bird', () => {
    expect(countsForAviary({ config: { official: true }, summary: { animal: 'duck' } })).toBe(true);
    expect(countsForAviary({ config: { official: false }, summary: { animal: 'duck' } })).toBe(false);
    expect(countsForAviary({ config: { official: true }, summary: { animal: null } })).toBe(false);
  });
});

describe('past days window', () => {
  it('goes back PAST_DAYS days but never before the first day', () => {
    expect(oldestPlayable(addDays(APP.archiveStart, 10))).toBe(APP.archiveStart);
    const today = addDays(APP.archiveStart, 100);
    expect(oldestPlayable(today)).toBe(addDays(today, -PAST_DAYS));
  });
});

import { dailyPick } from '../src/engine/minigames.ts';

describe('daily mini-games', () => {
  const items = Array.from({ length: 12 }, (_, i) => `p${i}`);
  it('gives everyone the same three puzzles on a day', () => {
    expect(dailyPick(items, 'stitch', '2026-12-11', '2026-12-01')).toEqual(dailyPick(items, 'stitch', '2026-12-11', '2026-12-01'));
    expect(dailyPick(items, 'stitch', '2026-12-11', '2026-12-01')).toHaveLength(3);
  });
  it('moves on to new puzzles the next day', () => {
    const a = dailyPick(items, 'stitch', '2026-12-11', '2026-12-01');
    const b = dailyPick(items, 'stitch', '2026-12-12', '2026-12-01');
    expect(a.filter((x) => b.includes(x))).toHaveLength(0);
  });
});
