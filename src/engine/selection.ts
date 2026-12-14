/**
 * Question selection: daily (deterministic), mixed/random, specialty,
 * revision (spaced repetition) and survival (rising difficulty).
 * Never fabricates questions: it only picks from the supplied pool.
 */
import type { Category, Difficulty, Question } from './types.ts';
import { hashString, mulberry32, shuffle } from './random.ts';

export interface QuestionHistory {
  /** qid -> last time seen (ms) */
  lastSeen: Record<string, number>;
  /** qid -> times seen */
  seenCount: Record<string, number>;
}

export const DIFFICULTY_RANK: Record<Difficulty, number> = { Basic: 0, Intermediate: 1, Advanced: 2 };

export function isPlayable(q: Question): boolean {
  return q.reviewStatus !== 'Disabled' && q.answers.length > 0;
}

/**
 * Greedy diverse pick: walks the ordered candidate list and prefers questions
 * whose specialty, subspecialty and leading tag have not appeared yet. Relaxes
 * the constraints progressively if the pool is too small.
 */
export function pickDiverse(ordered: Question[], n: number): Question[] {
  const chosen: Question[] = [];
  const used = new Set<string>();
  const levels: ((q: Question) => string[])[] = [
    (q) => [`s:${q.specialty}`, `ss:${q.subspecialty}`, ...q.tags.slice(0, 1).map((t) => `t:${t.toLowerCase()}`)],
    (q) => [`ss:${q.subspecialty}`, ...q.tags.slice(0, 1).map((t) => `t:${t.toLowerCase()}`)],
    (q) => q.tags.slice(0, 1).map((t) => `t:${t.toLowerCase()}`),
    () => [],
  ];
  for (const keysOf of levels) {
    for (const q of ordered) {
      if (chosen.length >= n) break;
      if (chosen.includes(q)) continue;
      const keys = keysOf(q);
      if (keys.some((k) => used.has(k))) continue;
      chosen.push(q);
      for (const k of [`s:${q.specialty}`, `ss:${q.subspecialty}`, ...q.tags.slice(0, 1).map((t) => `t:${t.toLowerCase()}`)]) used.add(k);
    }
    if (chosen.length >= n) break;
  }
  return chosen;
}

/** Daily difficulty pattern for 7 questions: gentle start, harder finish. */
const DAILY_PATTERN: Difficulty[] = ['Basic', 'Basic', 'Intermediate', 'Intermediate', 'Intermediate', 'Advanced', 'Advanced'];

/**
 * Deterministic daily set. Same date + same pool => same questions.
 * `exclude` (ids used on recent days) is honoured when the pool allows.
 * Callers persist the result so later imports can't change a past day.
 */
export function dailySet(date: string, pool: Question[], exclude: Set<string> = new Set(), n = 7): string[] {
  const playable = pool.filter(isPlayable).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const rnd = mulberry32(hashString(`medsafari:${date}`));
  const fresh = playable.filter((q) => !exclude.has(q.id));
  const base = fresh.length >= n * 3 ? fresh : playable;
  const shuffled = shuffle(base, rnd);
  const picked: Question[] = [];
  const used = new Set<string>();
  for (const level of DAILY_PATTERN.slice(0, n)) {
    const candidates = shuffled.filter((q) => !picked.includes(q));
    const want = candidates.find((q) => q.difficulty === level && !used.has(q.specialty) && !used.has(`ss:${q.subspecialty}`))
      ?? candidates.find((q) => !used.has(q.specialty))
      ?? candidates[0];
    if (!want) break;
    picked.push(want);
    used.add(want.specialty);
    used.add(`ss:${want.subspecialty}`);
  }
  return picked.map((q) => q.id);
}

/** Broad, category-tagged prompts (the daily-game style). */
export function isDailyPrompt(q: Question): boolean {
  return !!q.category && isPlayable(q);
}

/** Categories of a set of question ids, in first-appearance order. */
export function categoriesOf(ids: string[], qmap: Map<string, Question>): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const q = qmap.get(id);
    const c = q?.category ?? q?.subspecialty;
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}

/** How many prompts come from each of the day's categories. */
const THEME_SHAPE = [3, 2, 2];

/** Lighter, less clinical topics: at most one a day, and never the main (3-question) one. */
export const LIGHT_TOPICS = new Set<string>(['Hospital Life', 'Mixed Bag', 'Terminology', 'Public Health']);

/**
 * Themed daily set: three categories announced in advance, seven prompts drawn
 * 3-2-2 from them, interleaved so consecutive questions differ. Categories take
 * turns: the ones that have gone longest without appearing come first, so every
 * topic comes round before any repeats and no topic runs two days in a row.
 * `lastSeen` maps a category to how many days ago it last appeared.
 * Deterministic for a given date and pool. Falls back to the classic mixed set
 * when there are not enough category prompts.
 */
/** A daily prompt with plenty of accepted answers: anything sensible off the top of your head should count. */
export const BROAD_MIN_ANSWERS = 100;
const isBroad = (q: Question) => q.answers.length >= BROAD_MIN_ANSWERS;

export function themedDailySet(date: string, pool: Question[], exclude: Set<string> = new Set(), lastSeen: Map<string, number> = new Map(), n = 7): string[] {
  const prompts = pool.filter(isDailyPrompt).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (prompts.length < n) return dailySet(date, pool, exclude, n);
  const rnd = mulberry32(hashString(`medsafari:theme:${date}`));
  const byCat = new Map<Category, Question[]>();
  for (const q of shuffle(prompts, rnd)) {
    const list = byCat.get(q.category!) ?? [];
    list.push(q);
    byCat.set(q.category!, list);
  }
  // Broad prompts first: the more right answers there are, the more ways players have to score.
  for (const [c, list] of byCat) byCat.set(c, [...list.filter(isBroad), ...list.filter((q) => !isBroad(q))]);
  const freshCount = (c: Category) => (byCat.get(c) ?? []).filter((q) => !exclude.has(q.id)).length;
  const cats = shuffle([...byCat.keys()], rnd);
  // Longest-rested categories with enough fresh prompts first; the seeded
  // shuffle above breaks ties.
  const rest = (c: Category) => lastSeen.get(c) ?? Infinity;
  const ranked = [...cats].sort((a, b) => Number(freshCount(b) >= 2) - Number(freshCount(a) >= 2) || rest(b) - rest(a));
  const chosen: Category[] = [];
  for (const c of ranked) {
    if (chosen.length >= THEME_SHAPE.length) break;
    if (LIGHT_TOPICS.has(c) && chosen.some((x) => LIGHT_TOPICS.has(x))) continue;
    chosen.push(c);
  }
  // The lighter topic, if any, takes a 2-question slot.
  chosen.sort((a, b) => Number(LIGHT_TOPICS.has(a)) - Number(LIGHT_TOPICS.has(b)));
  const picked: Question[] = [];
  const take = (c: Category) => {
    const list = byCat.get(c) ?? [];
    const q = list.find((x) => !exclude.has(x.id) && !picked.includes(x)) ?? list.find((x) => !picked.includes(x));
    if (q) picked.push(q);
    return !!q;
  };
  // Interleave: one from each category, then the second round.
  const rounds = Math.max(...THEME_SHAPE);
  for (let r = 0; r < rounds; r++) chosen.forEach((c, i) => { if (r < THEME_SHAPE[i] && picked.length < n) take(c); });
  // Top up from any category if a theme ran dry.
  for (const q of shuffle(prompts, rnd)) {
    if (picked.length >= n) break;
    if (!picked.includes(q) && !exclude.has(q.id)) picked.push(q);
  }
  for (const q of prompts) {
    if (picked.length >= n) break;
    if (!picked.includes(q)) picked.push(q);
  }
  return picked.slice(0, n).map((q) => q.id);
}

/**
 * Order a pool so unseen questions come first, then the least recently seen.
 * A little randomness keeps games fresh.
 */
export function freshnessOrder(pool: Question[], history: QuestionHistory, now: number, rnd: () => number = Math.random): Question[] {
  return shuffle(pool, rnd)
    .map((q) => {
      const last = history.lastSeen[q.id];
      const ageDays = last == null ? 9999 : (now - last) / 86400000;
      const score = (last == null ? 1e6 : ageDays * 10) + rnd() * 20;
      return { q, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.q);
}

export interface SelectionOptions {
  count: number;
  specialties?: string[];
  difficulty?: Difficulty | 'Mixed';
  excludeIds?: Set<string>;
}

export interface SelectionResult {
  ids: string[];
  /** Set when the pool was smaller than requested. */
  shortfall?: { requested: number; available: number };
}

export function selectQuestions(pool: Question[], history: QuestionHistory, opts: SelectionOptions, now = Date.now()): SelectionResult {
  let candidates = pool.filter(isPlayable);
  if (opts.specialties?.length) {
    const set = new Set(opts.specialties);
    candidates = candidates.filter((q) => set.has(q.specialty) || set.has(q.subspecialty) || (!!q.category && set.has(q.category)));
  }
  if (opts.excludeIds) candidates = candidates.filter((q) => !opts.excludeIds!.has(q.id));
  let ordered = freshnessOrder(candidates, history, now);
  if (opts.difficulty && opts.difficulty !== 'Mixed') {
    const target = DIFFICULTY_RANK[opts.difficulty];
    // Exact difficulty first, adjacent levels after.
    ordered = [
      ...ordered.filter((q) => DIFFICULTY_RANK[q.difficulty] === target),
      ...ordered.filter((q) => Math.abs(DIFFICULTY_RANK[q.difficulty] - target) === 1),
    ];
  }
  const picked = pickDiverse(ordered, opts.count);
  const res: SelectionResult = { ids: picked.map((q) => q.id) };
  if (picked.length < opts.count) res.shortfall = { requested: opts.count, available: picked.length };
  return res;
}

/** Survival: next question with difficulty rising as the streak grows. */
export function survivalNext(pool: Question[], history: QuestionHistory, used: Set<string>, answeredCount: number, now = Date.now()): string | null {
  const target: Difficulty = answeredCount < 4 ? 'Basic' : answeredCount < 10 ? 'Intermediate' : 'Advanced';
  const candidates = pool.filter((q) => isPlayable(q) && !used.has(q.id));
  if (!candidates.length) return null;
  const ordered = freshnessOrder(candidates, history, now);
  const rank = DIFFICULTY_RANK[target];
  const pick =
    ordered.find((q) => DIFFICULTY_RANK[q.difficulty] === rank) ??
    ordered.find((q) => Math.abs(DIFFICULTY_RANK[q.difficulty] - rank) === 1) ??
    ordered[0];
  return pick.id;
}
