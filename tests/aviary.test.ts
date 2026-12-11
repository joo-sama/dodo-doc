import { describe, it, expect } from 'vitest';
import { countsForAviary } from '../src/engine/aviary.ts';

describe('aviary', () => {
  it('only the official daily with a bird adds to the aviary', () => {
    expect(countsForAviary({ config: { official: true }, summary: { animal: 'duck' } })).toBe(true);
    expect(countsForAviary({ config: { official: false }, summary: { animal: 'duck' } })).toBe(false);
    expect(countsForAviary({ config: { official: true }, summary: { animal: null } })).toBe(false);
  });
});
