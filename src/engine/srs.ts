/**
 * Lightweight spaced repetition (Leitner boxes) for Revision Mode.
 *
 * Each question has a box 0-5. Missing it sends it to box 0 (due tomorrow).
 * A strong answer (Registrar tier or above) moves it up a box; a basic
 * (Student/Foundation) answer keeps it where it is but marks it "basic", so
 * revision nudges you towards rarer answers.
 */
import type { Question, Tier } from './types.ts';

export const BOX_INTERVAL_DAYS = [1, 2, 4, 8, 16, 32];

export interface SrsItem {
  box: number;
  due: number;
  lastSeen: number;
  seen: number;
  misses: number;
  basicOnly: number;
  lastResult: 'correct' | 'basic' | 'missed';
}

export function updateSrs(prev: SrsItem | undefined, outcome: { correct: boolean; tier?: Tier }, now: number): SrsItem {
  const item: SrsItem = prev
    ? { ...prev }
    : { box: 0, due: now, lastSeen: now, seen: 0, misses: 0, basicOnly: 0, lastResult: 'missed' };
  item.seen += 1;
  item.lastSeen = now;
  if (!outcome.correct) {
    item.box = 0;
    item.misses += 1;
    item.lastResult = 'missed';
  } else if (outcome.tier === 'Student' || outcome.tier === 'Foundation') {
    item.basicOnly += 1;
    item.lastResult = 'basic';
    item.box = Math.max(item.box, 1);
  } else {
    item.box = Math.min(BOX_INTERVAL_DAYS.length - 1, item.box + 1);
    item.lastResult = 'correct';
  }
  item.due = now + BOX_INTERVAL_DAYS[item.box] * 86400000;
  return item;
}

export interface RevisionInput {
  pool: Question[];
  srs: Record<string, SrsItem>;
  bookmarked: Set<string>;
  /** specialty -> accuracy 0..1 with attempts */
  specialtyAccuracy: Record<string, { accuracy: number; attempts: number }>;
  now: number;
  count: number;
}

/** Priority score for revision: higher = more worth revising now. */
export function revisionPriority(q: Question, inp: RevisionInput): number {
  const item = inp.srs[q.id];
  let score = 0;
  if (item) {
    const overdueDays = (inp.now - item.due) / 86400000;
    if (overdueDays >= 0) score += 50 + Math.min(30, overdueDays * 3);
    if (item.lastResult === 'missed') score += 40;
    if (item.lastResult === 'basic') score += 15;
    score += Math.min(30, item.misses * 10);
    score += Math.min(20, item.basicOnly * 5);
    score -= item.box * 8;
  }
  if (inp.bookmarked.has(q.id)) score += 35;
  const spec = inp.specialtyAccuracy[q.specialty];
  if (spec && spec.attempts >= 5) score += (1 - spec.accuracy) * 30;
  return score;
}

export function revisionSet(inp: RevisionInput): { ids: string[]; reasons: Record<string, string> } {
  const reasons: Record<string, string> = {};
  const scored = inp.pool
    .filter((q) => q.reviewStatus !== 'Disabled')
    .map((q) => ({ q, s: revisionPriority(q, inp) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  const ids = scored.slice(0, inp.count).map((x) => x.q.id);
  for (const id of ids) {
    const item = inp.srs[id];
    reasons[id] = inp.bookmarked.has(id)
      ? 'Bookmarked'
      : item?.lastResult === 'missed'
        ? 'Missed last time'
        : item?.lastResult === 'basic'
          ? 'Only a basic answer so far'
          : item && item.due <= inp.now
            ? 'Due for review'
            : 'Weaker specialty';
  }
  return { ids, reasons };
}
