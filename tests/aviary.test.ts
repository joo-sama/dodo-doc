import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { sickBirdFor, nextVetCase } from '../src/engine/aviary.ts';
import { validateVetCases } from '../src/engine/vet.ts';

describe('aviary', () => {
  it('is deterministic per date and only picks owned birds', () => {
    const owned = ['chicken', 'ostrich'] as const;
    for (let d = 1; d <= 28; d++) {
      const k = `2027-02-${String(d).padStart(2, '0')}`;
      const s = sickBirdFor(k, [...owned]);
      expect(s).toBe(sickBirdFor(k, [...owned]));
      if (s) expect(owned).toContain(s);
    }
    expect(sickBirdFor('2026-12-13', [])).toBeNull();
  });
  it('makes some birds sick some days, not every day', () => {
    const all = ['chicken', 'kiwi', 'ostrich', 'peacock', 'dodo'] as any;
    let sick = 0;
    for (let d = 0; d < 365; d++) if (sickBirdFor(`day-${d}`, all)) sick++;
    expect(sick).toBeGreaterThan(80);
    expect(sick).toBeLessThan(220);
  });
  it('prefers unseen vet cases and recycles when all are seen', () => {
    const cases = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(nextVetCase(cases, ['a', 'b'])!.id).toBe('c');
    expect(nextVetCase(cases, ['a', 'b', 'c'])).not.toBeNull();
    expect(nextVetCase([], [])).toBeNull();
  });
});

describe('vet case bank', () => {
  it('has a substantial, valid set of cases', () => {
    const dir = new URL('../src/data/vet/', import.meta.url);
    const all = readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
    const { valid, errors } = validateVetCases(all);
    expect(errors).toEqual([]);
    expect(valid.length).toBeGreaterThanOrEqual(100);
  });
});
