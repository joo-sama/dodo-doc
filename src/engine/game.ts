/**
 * Game engine: a pure, serialisable state machine.
 *
 * Every transition takes `now` (ms since epoch) so that timers are computed
 * from deadlines, never from interval counts. This makes the engine safe
 * across refreshes, background tabs and app restarts, and easy to test.
 */
import type { Question, Tier } from './types.ts';
import { TIER_POINTS } from './types.ts';
import { matchAnswer, type Lexicon, type MatchResult } from './match.ts';
import { animalForScore, normalizeScore, type RewardId } from './scoring.ts';

export type GameMode =
  | 'daily'
  | 'archive'
  | 'unlimited'
  | 'specialty'
  | 'zen'
  | 'survival'
  | 'revision'
  | 'practice';

export const MODE_LABELS: Record<GameMode, string> = {
  daily: 'Daily Challenge',
  archive: 'Archive replay',
  unlimited: 'Unlimited Play',
  specialty: 'Specialty Challenge',
  zen: 'Zen Mode',
  survival: 'Survival',
  revision: 'Revision',
  practice: 'Practice',
};

export interface GameConfig {
  mode: GameMode;
  /** Official daily attempt: counts for streaks and daily records. */
  official: boolean;
  /** Daily / archive date key (YYYY-MM-DD). */
  date?: string;
  /** Seconds per question, or null for untimed. */
  timeLimit: number | null;
  explanations: 'immediate' | 'end';
  allowPause: boolean;
  allowHints: boolean;
  allowReveal: boolean;
  lives?: number;
  label?: string;
  specialties?: string[];
  difficulty?: string;
}

export type RunStatus = 'pending' | 'active' | 'paused' | 'correct' | 'skipped' | 'expired' | 'revealed';

export interface Attempt {
  text: string;
  at: number;
  kind: MatchResult['kind'] | 'chosen';
  answerIndex?: number;
  note?: string;
}

export interface QuestionRun {
  qid: string;
  status: RunStatus;
  startedAt?: number;
  deadline?: number;
  pausedRemaining?: number;
  /** Milliseconds the question has been actively on screen (excludes pauses). */
  activeMs: number;
  lastResumeAt?: number;
  attempts: Attempt[];
  answerIndex?: number;
  answerText?: string;
  points: number;
  tier?: Tier;
  darkHorse: boolean;
  responseMs?: number;
  hintUsed: boolean;
  revealed: boolean;
  endedAt?: number;
}

export type GamePhase = 'intro' | 'question' | 'feedback' | 'done';

export interface GameState {
  id: string;
  config: GameConfig;
  runs: QuestionRun[];
  index: number;
  phase: GamePhase;
  createdAt: number;
  finishedAt?: number;
  livesLeft?: number;
}

export interface GameSummary {
  total: number;
  max: number;
  questionCount: number;
  normalized: number;
  animal: RewardId | null;
  darkHorse: boolean;
  correct: number;
  missed: number;
  accuracy: number;
  bestQid?: string;
  bestPoints: number;
  avgResponseMs: number | null;
}

export interface GameRecord extends GameState {
  summary: GameSummary;
}

const isOpen = (r: QuestionRun) => r.status === 'active' || r.status === 'paused' || r.status === 'pending';
export const isFinished = (r: QuestionRun) => !isOpen(r);

function newRun(qid: string): QuestionRun {
  return { qid, status: 'pending', activeMs: 0, attempts: [], points: 0, darkHorse: false, hintUsed: false, revealed: false };
}

export function createGame(config: GameConfig, qids: string[], now: number, id?: string): GameState {
  return {
    id: id ?? `g-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    config,
    runs: qids.map(newRun),
    index: 0,
    phase: 'intro',
    createdAt: now,
    livesLeft: config.mode === 'survival' ? config.lives ?? 3 : undefined,
  };
}

function clone(s: GameState): GameState {
  return { ...s, runs: s.runs.map((r) => ({ ...r, attempts: r.attempts.slice() })) };
}

export function currentRun(s: GameState): QuestionRun | undefined {
  return s.runs[s.index];
}

/** Seconds remaining on the current question (null when untimed). */
export function remainingMs(run: QuestionRun, now: number): number | null {
  if (run.status === 'paused') return run.pausedRemaining ?? null;
  if (run.deadline == null) return null;
  return Math.max(0, run.deadline - now);
}

/** Begin (or re-enter, in Zen) the question at s.index. */
export function startQuestion(state: GameState, now: number): GameState {
  const s = clone(state);
  const run = s.runs[s.index];
  if (!run) return s;
  s.phase = 'question';
  if (run.status === 'pending') {
    run.status = 'active';
    run.startedAt = now;
    run.lastResumeAt = now;
    if (s.config.timeLimit) run.deadline = now + s.config.timeLimit * 1000;
  } else if (run.status === 'active' && s.config.mode === 'zen') {
    run.lastResumeAt = now;
  }
  return s;
}

function stopClock(run: QuestionRun, at: number) {
  if (run.lastResumeAt != null && run.status === 'active') run.activeMs += Math.max(0, at - run.lastResumeAt);
  run.lastResumeAt = undefined;
}

function endRun(s: GameState, run: QuestionRun, status: RunStatus, at: number) {
  stopClock(run, at);
  run.status = status;
  run.endedAt = at;
  if (s.config.mode === 'survival' && (status === 'skipped' || status === 'expired' || status === 'revealed')) {
    s.livesLeft = Math.max(0, (s.livesLeft ?? 0) - 1);
  }
  if (s.config.mode !== 'zen') s.phase = 'feedback';
}

/**
 * Expire the active question if its deadline has passed.
 * Called on every tick, before every submission and on resume.
 */
export function checkExpiry(state: GameState, now: number): GameState {
  const run = state.runs[state.index];
  if (!run || run.status !== 'active' || run.deadline == null || now < run.deadline) return state;
  const s = clone(state);
  const r = s.runs[s.index];
  endRun(s, r, 'expired', r.deadline!);
  return s;
}

export interface SubmitOutcome {
  state: GameState;
  result: MatchResult | { kind: 'closed' };
}

function accept(s: GameState, run: QuestionRun, q: Question, answerIndex: number, text: string, now: number) {
  const ans = q.answers[answerIndex];
  run.answerIndex = answerIndex;
  run.answerText = text;
  run.tier = ans.tier;
  // Zen is for learning: answers count as correct but earn no seeds.
  run.points = s.config.mode === 'zen' ? 0 : TIER_POINTS[ans.tier];
  run.darkHorse = !!ans.darkHorse;
  stopClock(run, now);
  run.responseMs = run.activeMs;
  run.status = 'correct';
  run.endedAt = now;
  if (s.config.mode !== 'zen') s.phase = 'feedback';
}

/** Submit a typed answer for the active question. */
export function submitAnswer(state: GameState, text: string, q: Question, now: number, lexicon?: Lexicon): SubmitOutcome {
  let s = checkExpiry(state, now);
  const run0 = s.runs[s.index];
  if (!run0 || run0.status !== 'active' || run0.qid !== q.id) return { state: s, result: { kind: 'closed' } };
  const result = matchAnswer(text, q, lexicon);
  if (result.kind === 'empty' || result.kind === 'tooLong') return { state: s, result };
  s = clone(s);
  const run = s.runs[s.index];
  const attempt: Attempt = { text: text.trim(), at: now, kind: result.kind };
  if (result.kind === 'accepted') attempt.answerIndex = result.answerIndex;
  run.attempts.push(attempt);
  if (result.kind === 'accepted') accept(s, run, q, result.answerIndex, text.trim(), now);
  return { state: s, result };
}

/** Confirm one option offered by a clarification prompt. */
export function chooseClarification(state: GameState, answerIndex: number, typed: string, q: Question, now: number): GameState {
  let s = checkExpiry(state, now);
  const run0 = s.runs[s.index];
  if (!run0 || run0.status !== 'active' || run0.qid !== q.id || !q.answers[answerIndex]) return s;
  s = clone(s);
  const run = s.runs[s.index];
  run.attempts.push({ text: typed.trim(), at: now, kind: 'chosen', answerIndex, note: q.answers[answerIndex].canonicalAnswer });
  accept(s, run, q, answerIndex, q.answers[answerIndex].canonicalAnswer, now);
  return s;
}

export function skipQuestion(state: GameState, now: number): GameState {
  let s = checkExpiry(state, now);
  const run0 = s.runs[s.index];
  if (!run0 || !(run0.status === 'active' || run0.status === 'paused')) return s;
  s = clone(s);
  endRun(s, s.runs[s.index], 'skipped', now);
  return s;
}

/** Pause the clock. `force` pauses even where the mode doesn't allow it (e.g. while a leave prompt is open). */
export function pauseQuestion(state: GameState, now: number, force = false): GameState {
  if (!state.config.allowPause && !force) return state;
  let s = checkExpiry(state, now);
  const run0 = s.runs[s.index];
  if (!run0 || run0.status !== 'active' || run0.deadline == null) return s;
  s = clone(s);
  const run = s.runs[s.index];
  stopClock(run, now);
  run.pausedRemaining = Math.max(0, run.deadline! - now);
  run.status = 'paused';
  return s;
}

export function resumeQuestion(state: GameState, now: number): GameState {
  const run0 = state.runs[state.index];
  if (!run0 || run0.status !== 'paused') return state;
  const s = clone(state);
  const run = s.runs[s.index];
  run.deadline = now + (run.pausedRemaining ?? 0);
  run.pausedRemaining = undefined;
  run.status = 'active';
  run.lastResumeAt = now;
  return s;
}

/** Zen: mark that a hint was viewed (no score towards achievements). */
export function useHint(state: GameState): GameState {
  const s = clone(state);
  const run = s.runs[s.index];
  if (run && isOpen(run)) run.hintUsed = true;
  return s;
}

/** Zen: reveal the answers for this question (scores 0). */
export function revealAnswers(state: GameState, now: number): GameState {
  const s = clone(state);
  const run = s.runs[s.index];
  if (!run || !isOpen(run)) return s;
  run.revealed = true;
  endRun(s, run, 'revealed', now);
  return s;
}

/** Zen: jump to any question. */
export function goToQuestion(state: GameState, index: number, now: number): GameState {
  if (index < 0 || index >= state.runs.length) return state;
  const s = clone(state);
  const cur = s.runs[s.index];
  if (cur) stopClock(cur, now);
  s.index = index;
  return startQuestion(s, now);
}

/** Survival: add another question to the queue. */
export function appendQuestion(state: GameState, qid: string): GameState {
  const s = clone(state);
  s.runs.push(newRun(qid));
  return s;
}

export function isGameOver(s: GameState): boolean {
  if (s.config.mode === 'survival') return (s.livesLeft ?? 0) <= 0;
  return s.index >= s.runs.length - 1 && s.runs.every(isFinished);
}

/** Move on from the feedback screen. Starts the next question immediately. */
export function nextQuestion(state: GameState, now: number): GameState {
  if (state.phase === 'done') return state;
  if (state.config.mode !== 'zen' && state.runs[state.index] && isOpen(state.runs[state.index])) return state;
  if (state.config.mode === 'survival' ? (state.livesLeft ?? 0) <= 0 : state.index >= state.runs.length - 1) {
    return finishGame(state, now);
  }
  const s = clone(state);
  s.index += 1;
  return startQuestion(s, now);
}

/** End the game. Open questions (e.g. Zen ones never answered) are closed as skipped. */
export function finishGame(state: GameState, now: number): GameState {
  const s = clone(state);
  for (const r of s.runs) {
    if (r.status === 'pending') {
      r.status = 'skipped';
      r.endedAt = now;
    } else if (r.status === 'active' || r.status === 'paused') {
      stopClock(r, now);
      r.status = 'skipped';
      r.endedAt = now;
    }
  }
  if (s.config.mode === 'survival') {
    // Remove an unplayed trailing question that was queued but never shown.
    s.runs = s.runs.filter((r) => r.startedAt != null || r.status !== 'skipped' || r.attempts.length > 0);
  }
  s.phase = 'done';
  s.finishedAt = now;
  return s;
}

/**
 * A past-day (or replay) game that was left part-way under the old rules, which saved it with the
 * rest marked skipped. Leaving such a game now saves nothing, so these records are dropped.
 */
export function isAbandoned(g: Pick<GameState, 'config' | 'runs'>): boolean {
  return !g.config.official && (g.config.mode === 'archive' || g.config.mode === 'daily') && g.runs.some((r) => r.startedAt == null);
}

/** Whether a mode awards animals. */
export function awardsAnimals(mode: GameMode): boolean {
  return mode !== 'zen' && mode !== 'survival';
}

/** True when a run counts towards achievements (no hints or reveals). */
export function runCounts(r: QuestionRun): boolean {
  return !r.hintUsed && !r.revealed;
}

export function summarize(s: GameState): GameSummary {
  const runs = s.runs;
  const counted = runs.filter(runCounts);
  const total = counted.reduce((n, r) => n + r.points, 0);
  const questionCount = runs.length;
  const max = questionCount * 100;
  const normalized = normalizeScore(total, questionCount);
  const correctRuns = runs.filter((r) => r.status === 'correct');
  const correct = correctRuns.length;
  const timed = correctRuns.filter((r) => r.responseMs != null && runCounts(r));
  let best: QuestionRun | undefined;
  for (const r of counted) if (r.points > 0 && (!best || r.points > best.points)) best = r;
  const darkHorse = counted.some((r) => r.darkHorse && r.status === 'correct');
  const animal = awardsAnimals(s.config.mode) ? animalForScore(normalized)?.id ?? null : null;
  return {
    total,
    max,
    questionCount,
    normalized,
    animal,
    darkHorse,
    correct,
    missed: questionCount - correct,
    accuracy: questionCount ? correct / questionCount : 0,
    bestQid: best?.qid,
    bestPoints: best?.points ?? 0,
    avgResponseMs: timed.length ? timed.reduce((n, r) => n + (r.responseMs ?? 0), 0) / timed.length : null,
  };
}

export function toRecord(s: GameState): GameRecord {
  return { ...s, summary: summarize(s) };
}
