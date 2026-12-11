import { describe, expect, it } from 'vitest';
import { countsForAviary } from '../src/engine/aviary.ts';
import { oldestPlayable, PAST_DAYS } from '../src/ui/launch.ts';
import { APP } from '../src/config.ts';
import { addDays } from '../src/engine/dates.ts';

describe('aviary rule', () => {
  it('only the official daily, played on the day, adds a bird', () => {
    expect(countsForAviary({ config: { official: true }, summary: { animal: 'kiwi' } })).toBe(true);
    expect(countsForAviary({ config: { official: false }, summary: { animal: 'kiwi' } })).toBe(false);
    expect(countsForAviary({ config: { official: true }, summary: { animal: null } })).toBe(false);
  });
});

describe('past days window', () => {
  it('goes back 30 days but never before the first day', () => {
    expect(oldestPlayable(addDays(APP.archiveStart, 10))).toBe(APP.archiveStart);
    const today = addDays(APP.archiveStart, 100);
    expect(oldestPlayable(today)).toBe(addDays(today, -PAST_DAYS));
  });
});
