import { describe, expect, it } from 'vitest';
import { mergeUserData, mergeMeta, dedupeOfficialDailies } from '../src/online/merge.ts';
import { claimsFor } from '../src/online/OnlineContext.tsx';
import { emptyData } from '../src/storage/model.ts';
import { createGame, startQuestion, submitAnswer, chooseClarification, nextQuestion, toRecord, type GameRecord } from '../src/engine/game.ts';
import { matchAnswer } from '../src/engine/match.ts';
import { textMatchesAnswer } from '../src/engine/verify.ts';
import { HTN } from './fixtures.ts';

function game(id: string, createdAt: number, over: Partial<GameRecord['config']> = {}): GameRecord {
  const g = createGame({ mode: 'unlimited', official: false, timeLimit: 30, explanations: 'end', allowPause: false, allowHints: false, allowReveal: false, ...over }, [HTN.id], createdAt, id);
  return toRecord({ ...g, phase: 'done', finishedAt: createdAt + 1000 });
}

describe('merging guest progress into an account', () => {
  it('keeps games from both sides', () => {
    const local = { ...emptyData(1), games: [game('a', 1), game('b', 2)] };
    const merged = mergeUserData(local, { games: [game('b', 2), game('c', 3)] });
    expect(merged.games.map((g) => g.id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps only the first official daily for a date', () => {
    const d1 = game('d1', 10, { mode: 'daily', official: true, date: '2026-12-11' });
    const d2 = game('d2', 20, { mode: 'daily', official: true, date: '2026-12-11' });
    const { games, dropped } = dedupeOfficialDailies([d2, d1]);
    expect(dropped).toEqual(['d2']);
    expect(games.find((g) => g.id === 'd2')!.config.official).toBe(false);
    expect(games.find((g) => g.id === 'd1')!.config.official).toBe(true);
  });

  it('combines notebooks, newest edit winning', () => {
    const local = { ...emptyData(1), notebook: [{ id: 'n1', type: 'note' as const, text: 'old', createdAt: 1 }] };
    const merged = mergeUserData(local, { notebook: [{ id: 'n1', type: 'note', text: 'new', createdAt: 1, updatedAt: 5 }, { id: 'n2', type: 'flag', createdAt: 2 }] });
    expect(merged.notebook.map((n) => n.id).sort()).toEqual(['n1', 'n2']);
    expect(merged.notebook.find((n) => n.id === 'n1')!.text).toBe('new');
  });

  it('keeps spaced-repetition items seen most recently', () => {
    const item = (lastSeen: number) => ({ box: lastSeen, due: 0, lastSeen, seen: 1, misses: 0, basicOnly: 0, lastResult: 'correct' as const });
    const merged = mergeUserData({ ...emptyData(1), srs: { q1: item(5), q2: item(1) } }, { srs: { q1: item(2), q2: item(9), q3: item(3) } });
    expect(merged.srs.q1.lastSeen).toBe(5);
    expect(merged.srs.q2.lastSeen).toBe(9);
    expect(merged.srs.q3).toBeDefined();
  });

  it('keeps daily sets already in this browser', () => {
    const merged = mergeUserData({ ...emptyData(1), dailySets: { d: ['local'] } }, { dailySets: { d: ['remote'], e: ['x'] } });
    expect(merged.dailySets).toEqual({ d: ['local'], e: ['x'] });
  });

  it('merges aviary and mini-game records without losing progress', () => {
    const m = mergeMeta(
      { firstLaunch: 50, aviary: { cured: ['2026-12-02'], seen: ['v1'], calls: 2, cures: 1, fed: 10 }, minigames: { odds: { played: 2, best: 5, total: 8, lastPlayed: 3 } } },
      { firstLaunch: 20, aviary: { cured: ['2026-12-01'], seen: ['v2'], calls: 1, cures: 1, fed: 40, firstCureAt: 7 }, minigames: { odds: { played: 4, best: 3, total: 9, lastPlayed: 9 }, stitch: { played: 1, best: 1, total: 1, lastPlayed: 1 } } },
    );
    expect(m.firstLaunch).toBe(20);
    expect(m.aviary!.cured).toEqual(['2026-12-01', '2026-12-02']);
    expect(m.aviary!.fed).toBe(40);
    expect(m.minigames!.odds).toEqual({ played: 4, best: 5, total: 9, lastPlayed: 9 });
    expect(m.minigames!.stitch).toBeDefined();
  });
});

describe('what the browser sends to the leaderboard', () => {
  it('sends the typed words for each credited answer, and the server accepts them', () => {
    const q2 = { ...HTN, id: 'TEST-0002' };
    let g = startQuestion(createGame({ mode: 'daily', official: true, date: '2026-12-11', timeLimit: 30, explanations: 'end', allowPause: false, allowHints: false, allowReveal: false }, [HTN.id, q2.id], 1000), 1000);
    g = submitAnswer(g, 'conns', HTN, 2000).state;
    g = nextQuestion(g, 3000);
    const amb = matchAnswer('hyperparathyroidism', q2);
    expect(amb.kind).toBe('ambiguous');
    g = submitAnswer(g, 'hyperparathyroidism', q2, 4000).state;
    g = chooseClarification(g, (amb as any).options[0], 'hyperparathyroidism', q2, 5000);
    const claims = claimsFor(toRecord(g));
    expect(claims[0]).toMatchObject({ qid: HTN.id, answerIndex: 2, text: 'conns', chosen: false });
    expect(claims[1]).toMatchObject({ qid: q2.id, text: 'hyperparathyroidism', chosen: true });
    expect(textMatchesAnswer(HTN, claims[0].answerIndex!, claims[0].text!)).toBe(true);
    expect(textMatchesAnswer(q2, claims[1].answerIndex!, claims[1].text!, true)).toBe(true);
  });
});
