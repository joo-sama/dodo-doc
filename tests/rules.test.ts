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

import { birdStem } from '../src/engine/vet.ts';

describe('vet cases about your bird', () => {
  it('puts the bird in the patient’s place and keeps the clinical details', () => {
    expect(birdStem('A 19-year-old student in Ibadan has 18 hours of abdominal pain.', 'kiwi')).toBe('Your kiwi (picture a 19-year-old student) has 18 hours of abdominal pain.');
    expect(birdStem('A 17-year-old girl with HbSS presents with fever.', 'dodo')).toBe('Your dodo (picture a 17-year-old girl) with HbSS presents with fever.');
    expect(birdStem('An 18-month-old girl suddenly becomes cyanosed.', 'kiwi')).toMatch(/^Your kiwi \(picture an 18-month-old girl\)/);
    expect(birdStem('A 28-year-old farmer was bitten.', 'kiwi')).toMatch(/picture a 28-year-old farmer/);
    expect(birdStem('Mrs Adeyemi, 46, has weight loss.', 'kiwi')).toBe('Your kiwi (picture Mrs Adeyemi, 46) has weight loss.');
  });
  it('leaves out cases that are not about a patient', () => {
    expect(birdStem('At autopsy, a woman found dead at home has a ligature mark.', 'kiwi')).toBeNull();
    expect(birdStem('A midwife in a district hospital is about to deliver the shoulder.', 'kiwi')).toBeNull();
  });
});
