import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { officialDailySet, textMatchesAnswer, verifyDaily, type DailyClaim } from '../src/engine/verify.ts';
import { themedDailySet, isDailyPrompt, LIGHT_TOPICS } from '../src/engine/selection.ts';
import { matchAnswer, buildLexicon } from '../src/engine/match.ts';
import { BUILT_IN } from '../src/data/bank.ts';
import { TIER_POINTS } from '../src/engine/types.ts';
import { bundleEngine, FUNCTION_ENGINE_OUT } from '../scripts/sync-function-engine.ts';
import { HTN } from './fixtures.ts';

const prompts = BUILT_IN.questions.filter(isDailyPrompt);
const index = prompts.map((q) => ({ id: q.id, category: q.category!, n: q.answers.length }));
const qmap = new Map(BUILT_IN.questions.map((q) => [q.id, q]));

describe('server-side daily verification', () => {
  it('the official set matches what the app picks with no history', () => {
    for (const date of ['2026-12-11', '2027-01-01', '2027-06-30']) {
      const server = officialDailySet(date, index, []);
      expect(server).toHaveLength(7);
      expect(server).toEqual(themedDailySet(date, BUILT_IN.questions, new Set(), new Map()));
    }
  });

  it('avoids recent questions and yesterday’s categories', () => {
    const d1 = officialDailySet('2026-12-11', index, []);
    const d2 = officialDailySet('2026-12-12', index, [d1], d1);
    expect(d2.some((id) => d1.includes(id))).toBe(false);
    const cats1 = new Set(d1.map((id) => qmap.get(id)!.category));
    expect(d2.filter((id) => cats1.has(qmap.get(id)!.category))).toEqual([]);
  });

  it('gives every topic a turn before any repeats, three a day', () => {
    const history: string[][] = [];
    const days: Set<string>[] = [];
    for (let i = 0; i < 40; i++) {
      const date = `2027-02-${String(1 + (i % 28)).padStart(2, '0')}-${i}`;
      const set = officialDailySet(date, index, history);
      const cats = new Set(set.map((id) => qmap.get(id)!.category!));
      expect(cats.size).toBe(3);
      // At most one lighter topic a day, and it is never the 3-question main topic.
      expect([...cats].filter((c) => LIGHT_TOPICS.has(c)).length).toBeLessThanOrEqual(1);
      expect(LIGHT_TOPICS.has(qmap.get(set[0])!.category!)).toBe(false);
      if (days.length) expect([...cats].filter((c) => days[days.length - 1].has(c))).toEqual([]);
      days.push(cats);
      history.unshift(set);
    }
    const total = new Set(index.map((e) => e.category)).size;
    const firstRound = days.slice(0, Math.floor(total / 3)).flatMap((d) => [...d]);
    expect(new Set(firstRound).size).toBe(firstRound.length);
  });

  it('scores typed answers itself and ignores claimed points', () => {
    const qids = officialDailySet('2026-12-11', index, []);
    const claims: DailyClaim[] = qids.map((qid, i) => {
      const q = qmap.get(qid)!;
      return i < 3 ? { qid, answerIndex: 0, text: q.answers[0].canonicalAnswer } : { qid, answerIndex: null };
    });
    const r = verifyDaily(qids, qmap, claims);
    const expected = qids.slice(0, 3).reduce((n, id) => n + TIER_POINTS[qmap.get(id)!.answers[0].tier], 0);
    expect(r.total).toBe(expected);
    expect(r.correct).toBe(3);
  });

  it('rejects a claimed answer the words do not match', () => {
    const qids = officialDailySet('2026-12-11', index, []);
    const q = qmap.get(qids[0])!;
    const rare = q.answers.findIndex((a) => a.darkHorse);
    const claims: DailyClaim[] = qids.map((qid) => ({ qid, answerIndex: null }));
    claims[0] = { qid: q.id, answerIndex: rare >= 0 ? rare : 0, text: 'banana sandwich' };
    const r = verifyDaily(qids, qmap, claims);
    expect(r.total).toBe(0);
    expect(r.runs[0].rejected).toBe('banana sandwich');
  });

  it('refuses submissions for different questions', () => {
    const qids = officialDailySet('2026-12-11', index, []);
    const other = officialDailySet('2026-12-12', index, []);
    expect(() => verifyDaily(qids, qmap, other.map((qid) => ({ qid })))).toThrow();
    expect(() => verifyDaily(qids, qmap, qids.slice(0, 6).map((qid) => ({ qid })))).toThrow();
  });

  it('accepts aliases, typos and clarification choices the app accepts', () => {
    expect(textMatchesAnswer(HTN, 0, 'CKD')).toBe(true);
    expect(textMatchesAnswer(HTN, 3, 'phaeochromocytomma')).toBe(true);
    expect(textMatchesAnswer(HTN, 4, 'CKD')).toBe(false);
    const amb = matchAnswer('hyperparathyroidism', HTN);
    expect(amb.kind).toBe('ambiguous');
    if (amb.kind === 'ambiguous') for (const i of amb.options) expect(textMatchesAnswer(HTN, i, 'hyperparathyroidism', true)).toBe(true);
  });

  it('anything the app accepts (with the full word list) the server accepts too', () => {
    const lex = buildLexicon(BUILT_IN.questions);
    const sample = prompts.slice(0, 40);
    for (const q of sample) {
      for (let i = 0; i < q.answers.length; i += 7) {
        for (const t of [q.answers[i].canonicalAnswer, ...q.answers[i].aliases.slice(0, 2)]) {
          const r = matchAnswer(t, q, lex);
          if (r.kind === 'accepted') expect(textMatchesAnswer(q, r.answerIndex, t), `${q.id} ${t}`).toBe(true);
        }
      }
    }
  });

  it('the edge function bundle is up to date and scores like the app', async () => {
    expect(readFileSync(FUNCTION_ENGINE_OUT, 'utf8'), 'stale: run node scripts/sync-function-engine.ts').toBe(bundleEngine());
    const fn = await import(`../${FUNCTION_ENGINE_OUT}`);
    for (const date of ['2026-12-11', '2027-03-04']) {
      const qids = officialDailySet(date, index, []);
      expect(fn.officialDailySet(date, index, [])).toEqual(qids);
      const claims = qids.map((qid) => ({ qid, answerIndex: 1, text: qmap.get(qid)!.answers[1].aliases[0] ?? qmap.get(qid)!.answers[1].canonicalAnswer }));
      expect(fn.verifyDaily(qids, qmap, claims)).toEqual(verifyDaily(qids, qmap, claims));
    }
  });
});
