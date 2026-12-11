import { describe, expect, it } from 'vitest';
import { dailySet, selectQuestions, survivalNext, themedDailySet } from '../src/engine/selection.ts';
import { revisionSet, updateSrs } from '../src/engine/srs.ts';
import { streaks } from '../src/engine/stats.ts';
import { analyzeImport } from '../src/engine/importer.ts';
import { checkBackup, makeBackup, emptyData, DEFAULT_SETTINGS } from '../src/storage/model.ts';
import { addDays, dateKey } from '../src/engine/dates.ts';
import { HTN, OTHER } from './fixtures.ts';
import type { Question } from '../src/engine/types.ts';
import { SPECIALTIES } from '../src/engine/types.ts';

const pool: Question[] = Array.from({ length: 60 }, (_, i) => ({
  ...HTN,
  id: `POOL-${String(i).padStart(4, '0')}`,
  question: `Question number ${i}`,
  specialty: SPECIALTIES[i % 6],
  subspecialty: `Sub ${i % 9}`,
  tags: [`Tag ${i}`],
  difficulty: (['Basic', 'Intermediate', 'Advanced'] as const)[i % 3],
}));
const noHistory = { lastSeen: {}, seenCount: {} };

describe('question selection', () => {
  it('daily sets are deterministic and duplicate-free', () => {
    const a = dailySet('2026-12-11', pool);
    const b = dailySet('2026-12-11', [...pool].reverse());
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(7);
    expect(dailySet('2026-12-12', pool)).not.toEqual(a);
  });
  it('daily sets mix specialties', () => {
    const ids = dailySet('2026-12-11', pool);
    const specs = new Set(ids.map((id) => pool.find((q) => q.id === id)!.specialty));
    expect(specs.size).toBe(6);
  });
  it('excludes disabled questions', () => {
    const disabled = pool.map((q, i) => (i % 2 ? { ...q, reviewStatus: 'Disabled' as const } : q));
    const ids = selectQuestions(disabled, noHistory, { count: 20 }).ids;
    for (const id of ids) expect(disabled.find((q) => q.id === id)!.reviewStatus).not.toBe('Disabled');
    for (const id of dailySet('2026-01-01', disabled)) expect(disabled.find((q) => q.id === id)!.reviewStatus).not.toBe('Disabled');
  });
  it('filters by specialty and reports shortfalls', () => {
    const r = selectQuestions(pool, noHistory, { count: 30, specialties: ['Anatomy'] });
    expect(r.ids.every((id) => pool.find((q) => q.id === id)!.specialty === 'Anatomy')).toBe(true);
    expect(r.shortfall).toEqual({ requested: 30, available: 10 });
    expect(new Set(r.ids).size).toBe(r.ids.length);
  });
  it('prefers unseen questions', () => {
    const lastSeen: Record<string, number> = {};
    pool.slice(0, 50).forEach((q) => (lastSeen[q.id] = Date.now()));
    const r = selectQuestions(pool, { lastSeen, seenCount: {} }, { count: 7 });
    expect(r.ids.filter((id) => !lastSeen[id]).length).toBeGreaterThanOrEqual(7);
  });
  it('survival returns unused questions', () => {
    const used = new Set(pool.slice(0, 59).map((q) => q.id));
    expect(survivalNext(pool, noHistory, used, 20)).toBe(pool[59].id);
    expect(survivalNext(pool, noHistory, new Set(pool.map((q) => q.id)), 1)).toBeNull();
  });
});

describe('revision / spaced repetition', () => {
  it('prioritises missed and bookmarked questions', () => {
    const now = Date.now();
    const srs = { [pool[3].id]: updateSrs(undefined, { correct: false }, now - 3 * 86400000), [pool[4].id]: updateSrs(undefined, { correct: true, tier: 'Professor' }, now) };
    const r = revisionSet({ pool, srs, bookmarked: new Set([pool[7].id]), specialtyAccuracy: {}, now, count: 5 });
    expect(r.ids[0]).toBe(pool[3].id);
    expect(r.ids).toContain(pool[7].id);
    expect(r.ids).not.toContain(pool[4].id);
  });
  it('moves boxes up on strong answers and resets on misses', () => {
    let s = updateSrs(undefined, { correct: true, tier: 'Professor' }, 0);
    expect(s.box).toBe(1);
    s = updateSrs(s, { correct: true, tier: 'Consultant' }, 0);
    expect(s.box).toBe(2);
    s = updateSrs(s, { correct: false }, 0);
    expect(s.box).toBe(0);
  });
});

describe('dates and streaks', () => {
  it('computes date keys in the chosen timezone (midnight crossing)', () => {
    const t = Date.UTC(2026, 11, 10, 23, 30); // 23:30 UTC = 00:30 in Lagos (UTC+1)
    expect(dateKey(t, 'Africa/Lagos')).toBe('2026-12-11');
    expect(dateKey(t, 'UTC')).toBe('2026-12-10');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('counts streaks only from official dailies', () => {
    const g = (date: string, official = true) => ({ config: { mode: 'daily', official, date }, summary: {}, runs: [] }) as any;
    const games = [g('2026-12-08'), g('2026-12-09'), g('2026-12-10'), g('2026-12-11', false)];
    expect(streaks(games, '2026-12-11')).toEqual({ current: 3, longest: 3 });
    expect(streaks(games, '2026-12-13')).toEqual({ current: 0, longest: 3 });
  });
});

describe('import and backup', () => {
  it('reports new, updated, duplicate and invalid questions', () => {
    const existing = [HTN];
    const text = JSON.stringify({ questions: [
      { ...HTN, id: 'NEWQ-0001', question: 'A brand new question?' },
      { ...HTN, explanation: 'changed' },
      { ...HTN, id: 'NEWQ-0002' },
      { ...HTN, id: 'NEWQ-0001', question: 'dup id' },
      { ...HTN, id: 'BAD-0001', question: 'x', answers: [{ ...HTN.answers[0], points: 99 }] },
    ] });
    const r = analyzeImport(text, existing);
    expect(r.toAdd.map((q) => q.id)).toEqual(['NEWQ-0001']);
    expect(r.toUpdate.map((q) => q.id)).toEqual([HTN.id]);
    expect(r.duplicateTextConflicts[0].id).toBe('NEWQ-0002');
    expect(r.duplicateIdsInFile).toEqual(['NEWQ-0001']);
    expect(r.invalidIds).toEqual(['BAD-0001']);
    expect(analyzeImport('not json', existing).parseError).toBeTruthy();
  });
  it('detects alias conflicts on import', () => {
    const bad = { ...HTN, id: 'ALIAS-0001', question: 'Alias conflict?', answers: [HTN.answers[0], { ...HTN.answers[1], aliases: ['CKD'] }] };
    const r = analyzeImport(JSON.stringify([bad]), []);
    expect(r.invalid.some((i) => i.message.includes('alias conflict'))).toBe(true);
  });
  it('round-trips a backup and rejects foreign files', () => {
    const b = makeBackup(emptyData(), DEFAULT_SETTINGS, null);
    const c = checkBackup(JSON.stringify(b));
    expect(c.ok).toBe(true);
    expect(checkBackup('{"hello":1}').ok).toBe(false);
    expect(checkBackup('nope').ok).toBe(false);
    expect(checkBackup(JSON.stringify({ ...b, schemaVersion: 99 })).ok).toBe(false);
  });
});

describe('themed daily set', () => {
  const cats = ['Hospital Life', 'Terminology', 'Anatomy', 'Drugs', 'Mind', 'Surgery'] as const;
  const prompts = cats.flatMap((c, ci) =>
    Array.from({ length: 6 }, (_, i) => ({ ...HTN, id: `CT${ci}-${i}`, question: `${c} prompt ${i}`, category: c })),
  );
  const pool = [...prompts, HTN, OTHER];
  it('is deterministic and uses four categories split 2-2-2-1', () => {
    const a = themedDailySet('2027-01-05', pool);
    expect(a).toEqual(themedDailySet('2027-01-05', pool));
    expect(a).toHaveLength(7);
    expect(new Set(a).size).toBe(7);
    const byId = new Map(prompts.map((q) => [q.id, q.category]));
    const counts: Record<string, number> = {};
    for (const id of a) counts[byId.get(id)!] = (counts[byId.get(id)!] ?? 0) + 1;
    expect(Object.values(counts).sort()).toEqual([1, 2, 2, 2]);
    expect(byId.get(a[0])).not.toBe(byId.get(a[1]));
  });
  it('avoids recently used prompts and yesterday’s categories when it can', () => {
    const first = themedDailySet('2027-01-05', pool);
    const yesterday = new Set(first.map((id) => prompts.find((q) => q.id === id)!.category as string));
    const next = themedDailySet('2027-01-06', pool, new Set(first), yesterday);
    expect(next.some((id) => first.includes(id))).toBe(false);
    const nextCats = new Set(next.map((id) => prompts.find((q) => q.id === id)!.category as string));
    expect([...nextCats].filter((c) => yesterday.has(c)).length).toBeLessThanOrEqual(2);
  });
  it('falls back to the classic set without category prompts', () => {
    expect(themedDailySet('2027-01-05', [HTN, OTHER], new Set(), new Set(), 2)).toHaveLength(2);
  });
});
