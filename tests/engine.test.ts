import { describe, expect, it } from 'vitest';
import {
  createGame, startQuestion, submitAnswer, skipQuestion, checkExpiry, nextQuestion, summarize, chooseClarification,
  pauseQuestion, resumeQuestion, appendQuestion, finishGame, type GameConfig,
} from '../src/engine/game.ts';
import { animalForScore, normalizeScore } from '../src/engine/scoring.ts';
import { HTN, OTHER } from './fixtures.ts';
import type { Question } from '../src/engine/types.ts';

const cfg = (over: Partial<GameConfig> = {}): GameConfig => ({
  mode: 'daily', official: true, timeLimit: 30, explanations: 'immediate', allowPause: false, allowHints: false, allowReveal: false, ...over,
});
const qs: Question[] = Array.from({ length: 7 }, (_, i) => ({ ...HTN, id: `TEST-${i + 10}` }));
const T0 = 1_000_000;

function play(answers: (string | null)[]) {
  let g = createGame(cfg(), qs.map((q) => q.id), T0);
  let t = T0;
  g = startQuestion(g, t);
  answers.forEach((a, i) => {
    t += 1000;
    if (a === null) g = skipQuestion(g, t);
    else {
      g = submitAnswer(g, a, qs[i], t).state;
      if (g.runs[i].status === 'active') g = checkExpiry(g, t + 30_000); // wrong answer, then time runs out
    }
    if (i < answers.length - 1) g = nextQuestion(g, t);
  });
  return nextQuestion(g, t + 1);
}

describe('game engine', () => {
  it('awards tier points and ends the question on a correct answer', () => {
    let g = startQuestion(createGame(cfg(), [qs[0].id], T0), T0);
    const out = submitAnswer(g, 'Liddle syndrome', qs[0], T0 + 4000);
    expect(out.result.kind).toBe('accepted');
    g = out.state;
    expect(g.runs[0].status).toBe('correct');
    expect(g.runs[0].points).toBe(100);
    expect(g.runs[0].darkHorse).toBe(true);
    expect(g.runs[0].responseMs).toBe(4000);
    expect(g.phase).toBe('feedback');
  });

  it('allows retries after wrong answers without restarting the timer', () => {
    let g = startQuestion(createGame(cfg(), [qs[0].id], T0), T0);
    const deadline = g.runs[0].deadline;
    g = submitAnswer(g, 'banana', qs[0], T0 + 1000).state;
    g = submitAnswer(g, 'essential hypertension', qs[0], T0 + 2000).state;
    expect(g.runs[0].status).toBe('active');
    expect(g.runs[0].deadline).toBe(deadline);
    expect(g.runs[0].attempts.map((a) => a.kind)).toEqual(['unrecognized', 'incorrect']);
    g = submitAnswer(g, 'CKD', qs[0], T0 + 3000).state;
    expect(g.runs[0].points).toBe(10);
  });

  it('never awards points twice (rapid double submission)', () => {
    let g = startQuestion(createGame(cfg(), [qs[0].id], T0), T0);
    g = submitAnswer(g, 'Liddle syndrome', qs[0], T0 + 1000).state;
    const second = submitAnswer(g, 'Phaeochromocytoma', qs[0], T0 + 1001);
    expect(second.result.kind).toBe('closed');
    expect(second.state.runs[0].points).toBe(100);
    expect(summarize(second.state).total).toBe(100);
  });

  it('rejects answers after the deadline and records expiry', () => {
    let g = startQuestion(createGame(cfg(), [qs[0].id], T0), T0);
    const out = submitAnswer(g, 'CKD', qs[0], T0 + 30_000);
    expect(out.result.kind).toBe('closed');
    expect(out.state.runs[0].status).toBe('expired');
    expect(out.state.runs[0].points).toBe(0);
    expect(out.state.phase).toBe('feedback');
  });

  it('expires a question that ran out while the app was closed', () => {
    const g = startQuestion(createGame(cfg(), [qs[0].id, qs[1].id], T0), T0);
    const resumed = checkExpiry(JSON.parse(JSON.stringify(g)), T0 + 10 * 60_000);
    expect(resumed.runs[0].status).toBe('expired');
    expect(resumed.runs[0].endedAt).toBe(T0 + 30_000);
    // The next question does not start until the player is ready.
    expect(resumed.runs[1].status).toBe('pending');
  });

  it('skipping scores zero and moves to feedback', () => {
    let g = startQuestion(createGame(cfg(), [qs[0].id], T0), T0);
    g = skipQuestion(g, T0 + 500);
    expect(g.runs[0].status).toBe('skipped');
    expect(g.phase).toBe('feedback');
  });

  it('totals seven questions correctly', () => {
    const g = play(['Liddle syndrome', 'CKD', null, 'Phaeochromocytoma', 'banana', 'Primary aldosteronism', 'renal artery stenosis']);
    expect(g.phase).toBe('done');
    const s = summarize(g);
    expect(s.total).toBe(100 + 10 + 0 + 75 + 0 + 50 + 25);
    expect(s.max).toBe(700);
    expect(s.correct).toBe(5);
    expect(s.animal).toBe('peacock'); // 260 seeds
    expect(s.darkHorse).toBe(true);
  });

  it('clarification confirms the chosen answer', () => {
    let g = startQuestion(createGame(cfg(), [qs[0].id], T0), T0);
    const out = submitAnswer(g, 'hyperparathyroidism', qs[0], T0 + 1000);
    expect(out.result.kind).toBe('ambiguous');
    if (out.result.kind !== 'ambiguous') return;
    g = chooseClarification(out.state, out.result.options[1], 'hyperparathyroidism', qs[0], T0 + 2000);
    expect(g.runs[0].status).toBe('correct');
    expect(g.runs[0].points).toBe(75);
  });

  it('pausing in practice preserves the remaining time', () => {
    let g = startQuestion(createGame(cfg({ allowPause: true, official: false, mode: 'unlimited' }), [qs[0].id], T0), T0);
    g = pauseQuestion(g, T0 + 10_000);
    expect(g.runs[0].pausedRemaining).toBe(20_000);
    g = resumeQuestion(g, T0 + 500_000);
    expect(g.runs[0].deadline).toBe(T0 + 520_000);
    expect(checkExpiry(g, T0 + 510_000).runs[0].status).toBe('active');
  });

  it('cannot pause the official daily', () => {
    let g = startQuestion(createGame(cfg(), [qs[0].id], T0), T0);
    expect(pauseQuestion(g, T0 + 1000)).toBe(g);
  });

  it('survival loses lives on skips/timeouts only', () => {
    let g = startQuestion(createGame(cfg({ mode: 'survival', official: false, lives: 3 }), [qs[0].id], T0), T0);
    g = submitAnswer(g, 'banana', qs[0], T0 + 100).state;
    expect(g.livesLeft).toBe(3);
    g = skipQuestion(g, T0 + 200);
    expect(g.livesLeft).toBe(2);
    g = nextQuestion(appendQuestion(g, qs[1].id), T0 + 300);
    g = checkExpiry(g, T0 + 300 + 30_000);
    expect(g.livesLeft).toBe(1);
    g = nextQuestion(appendQuestion(g, qs[2].id), T0 + 40_000);
    g = skipQuestion(g, T0 + 41_000);
    expect(g.livesLeft).toBe(0);
    g = nextQuestion(g, T0 + 42_000);
    expect(g.phase).toBe('done');
    expect(summarize(g).animal).toBeNull();
  });

  it('zen hints/reveals do not count', () => {
    let g = startQuestion(createGame(cfg({ mode: 'zen', official: false, timeLimit: null }), [qs[0].id], T0), T0);
    g = { ...g, runs: g.runs.map((r) => ({ ...r, hintUsed: true })) };
    g = submitAnswer(g, 'Liddle syndrome', qs[0], T0 + 100).state;
    g = finishGame(g, T0 + 200);
    expect(summarize(g).total).toBe(0);
  });
});

describe('scoring and animals', () => {
  it('maps thresholds exactly', () => {
    const cases: [number, string | null][] = [[0, null], [29, null], [30, 'chicken'], [79, 'chicken'], [80, 'kiwi'], [159, 'kiwi'], [160, 'ostrich'], [249, 'ostrich'], [250, 'peacock'], [339, 'peacock'], [340, 'dodo'], [499, 'dodo'], [500, 'cassowary'], [700, 'cassowary']];
    for (const [s, a] of cases) expect(animalForScore(s)?.id ?? null).toBe(a);
  });
  it('normalises non-standard game lengths to 700', () => {
    expect(normalizeScore(500, 10)).toBe(350);
    expect(normalizeScore(100, 5)).toBe(140);
    expect(normalizeScore(360, 7)).toBe(360);
  });
});
