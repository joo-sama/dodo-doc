/**
 * Server-side checks for the friends leaderboard.
 *
 * The browser plays the daily game as usual, then sends only what the player
 * typed (and which answer each attempt was credited to). The server re-runs the
 * same answer matcher on those words and works out the score itself, so a
 * leaderboard score can't be made up. This file is pure and shared by the app,
 * the tests and the `daily` Supabase edge function.
 */
import type { Category, Question } from './types.ts';
import { TIER_POINTS } from './types.ts';
import { matchAnswer, MAX_INPUT_LENGTH } from './match.ts';
import { animalForScore } from './scoring.ts';
import { themedDailySet } from './selection.ts';

/** What the browser claims for one question. */
export interface DailyClaim {
  qid: string;
  /** Answer the player was credited with, or null/undefined when missed. */
  answerIndex?: number | null;
  /** The words they typed for that answer. */
  text?: string;
  /** True when the answer was picked from a "Did you mean…?" prompt. */
  chosen?: boolean;
}

export interface VerifiedRun {
  qid: string;
  answerIndex: number | null;
  points: number;
  rare: boolean;
  /** Set when a claimed answer was not accepted by the server. */
  rejected?: string;
}

export interface VerifiedDaily {
  total: number;
  correct: number;
  bird: string | null;
  rare: boolean;
  runs: VerifiedRun[];
}

/** True when `text` really matches answer `idx` of `q`. */
export function textMatchesAnswer(q: Question, idx: number, text: string, chosen = false): boolean {
  if (!q.answers[idx] || typeof text !== 'string') return false;
  const t = text.trim();
  if (!t || t.length > MAX_INPUT_LENGTH) return false;
  const whole = matchAnswer(t, q);
  if (whole.kind === 'accepted' && whole.answerIndex === idx) return true;
  if (whole.kind === 'ambiguous' && whole.options.includes(idx)) return true;
  // The app's matcher also uses a bank-wide word list, which can only make it
  // stricter. Checking the answer on its own covers any path it took.
  const alone = matchAnswer(t, { ...q, answers: [q.answers[idx]], incorrectAnswers: [] });
  if (alone.kind === 'accepted') return true;
  return chosen && alone.kind === 'ambiguous';
}

/**
 * Score a daily submission. `qids` is the official set for the day (in order)
 * and `questions` must contain each of them.
 */
export function verifyDaily(qids: string[], questions: Map<string, Question>, claims: DailyClaim[]): VerifiedDaily {
  if (!Array.isArray(claims) || claims.length !== qids.length) throw new Error('Submission does not match today’s questions.');
  const runs: VerifiedRun[] = qids.map((qid, i) => {
    const c = claims[i];
    if (!c || c.qid !== qid) throw new Error('Submission does not match today’s questions.');
    const q = questions.get(qid);
    if (!q) throw new Error(`Question ${qid} is missing on the server.`);
    if (c.answerIndex == null) return { qid, answerIndex: null, points: 0, rare: false };
    const idx = Number(c.answerIndex);
    if (!Number.isInteger(idx) || !textMatchesAnswer(q, idx, c.text ?? '', !!c.chosen)) {
      return { qid, answerIndex: null, points: 0, rare: false, rejected: String(c.text ?? '').slice(0, MAX_INPUT_LENGTH) };
    }
    const a = q.answers[idx];
    return { qid, answerIndex: idx, points: TIER_POINTS[a.tier], rare: !!a.darkHorse };
  });
  const total = runs.reduce((n, r) => n + r.points, 0);
  return {
    total,
    correct: runs.filter((r) => r.answerIndex != null).length,
    bird: animalForScore(total)?.id ?? null,
    rare: runs.some((r) => r.rare),
    runs,
  };
}

/** One line of the published daily-prompt index (enough to choose a day's set). */
export interface DailyIndexEntry {
  id: string;
  category: Category;
  /** How many answers the prompt accepts. */
  n?: number;
}

/**
 * The official set for a date, shared by everyone. `recent` holds the official
 * sets of the previous days, newest first, so questions don't repeat and
 * categories take turns; `yesterday` is the previous day's set.
 */
/** Days since each category last appeared, from sets ordered newest first (index 0 = yesterday). */
export function lastSeenFrom(sets: string[][], categoryOf: Map<string, string | undefined>): Map<string, number> {
  const seen = new Map<string, number>();
  sets.forEach((ids, i) => {
    for (const id of ids) {
      const c = categoryOf.get(id);
      if (c && !seen.has(c)) seen.set(c, i + 1);
    }
  });
  return seen;
}

export function officialDailySet(date: string, index: DailyIndexEntry[], recent: string[][], yesterday: string[] = []): string[] {
  // The index carries each prompt's answer count (n), so the server can favour broad prompts like the app does.
  const pool = index.map((e) => ({ id: e.id, category: e.category, reviewStatus: 'Approved', answers: new Array(e.n ?? 1).fill({}) }) as unknown as Question);
  const byId = new Map(index.map((e) => [e.id, e.category]));
  const exclude = new Set(recent.flat());
  return themedDailySet(date, pool, exclude, lastSeenFrom([yesterday, ...recent], byId));
}
