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
/** Short, standard unit names shown to players (the bank keeps its own names). */
export const CATEGORY_LABEL: Record<string, string> = {
  'Brain & Nerves': 'Neurology',
  Mind: 'Psychiatry',
  Children: 'Paediatrics',
  "Women's Health": 'Obs & Gynae',
  'Heart & Circulation': 'Cardiology',
  'Lungs & Breathing': 'Respiratory',
  'Blood & Cancer': 'Haem & Onc',
  'Skin, Eyes & ENT': 'Derm, Ophth & ENT',
  'Kidneys & Hormones': 'Renal & Endo',
  'Gut & Liver': 'Gastro',
  Infections: 'Infectious Disease',
  Drugs: 'Pharmacology',
  Emergencies: 'Emergency Medicine',
  'On the Wards': 'Clinical Practice',
  'Mixed Bag': 'General Medicine',
  'Eponyms & History': 'Eponyms',
};
export const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c;

export function categoriesOf(ids: string[], qmap: Map<string, Question>): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const q = qmap.get(id);
    const raw = q?.category ?? q?.subspecialty;
    const c = raw ? categoryLabel(raw) : undefined;
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}

/** How many prompts come from each of the day's categories. */
const THEME_SHAPE = [2, 2, 2, 1];

/**
 * Themed daily set: four categories announced in advance, seven prompts drawn
 * 2-2-2-1 from them, interleaved so consecutive questions differ.
 * Deterministic for a given date and pool. Falls back to the classic mixed set
 * when there are not enough category prompts.
 */
export function themedDailySet(date: string, pool: Question[], exclude: Set<string> = new Set(), avoidCategories: Set<string> = new Set(), n = 7): string[] {
  const prompts = pool.filter(isDailyPrompt).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (prompts.length < n) return dailySet(date, pool, exclude, n);
  const rnd = mulberry32(hashString(`medsafari:theme:${date}`));
  const byCat = new Map<Category, Question[]>();
  for (const q of shuffle(prompts, rnd)) {
    const list = byCat.get(q.category!) ?? [];
    list.push(q);
    byCat.set(q.category!, list);
  }
  const freshCount = (c: Category) => (byCat.get(c) ?? []).filter((q) => !exclude.has(q.id)).length;
  const cats = shuffle([...byCat.keys()], rnd);
  // Prefer categories with enough fresh prompts that weren't used yesterday.
  const ranked = [
    ...cats.filter((c) => !avoidCategories.has(c) && freshCount(c) >= 2),
    ...cats.filter((c) => avoidCategories.has(c) && freshCount(c) >= 2),
    ...cats.filter((c) => freshCount(c) < 2),
  ];
  const chosen = ranked.slice(0, THEME_SHAPE.length);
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
