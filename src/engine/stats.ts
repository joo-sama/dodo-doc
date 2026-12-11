/** Statistics and streaks, derived entirely from stored game records. */
import type { GameRecord, QuestionRun } from './game.ts';
import { runCounts } from './game.ts';
import type { Question, Tier } from './types.ts';
import { TIERS } from './types.ts';
import { addDays } from './dates.ts';

export const MIN_ATTEMPTS_FOR_LABEL = 8;

export interface SpecialtyStat {
  specialty: string;
  attempts: number;
  correct: number;
  accuracy: number;
  avgScore: number;
  avgResponseMs: number | null;
  tiers: Record<Tier, number>;
  recent: string[];
}

export interface GeneralStats {
  games: number;
  dailyGames: number;
  practiceGames: number;
  questions: number;
  correct: number;
  carrots: number;
  accuracy: number;
  avgGameScore: number;
  bestGameScore: number;
  avgResponseMs: number | null;
  totalPlayMs: number;
  currentStreak: number;
  longestStreak: number;
  darkHorses: number;
}

export function officialDailies(games: GameRecord[]): Map<string, GameRecord> {
  const m = new Map<string, GameRecord>();
  for (const g of games) if (g.config.mode === 'daily' && g.config.official && g.config.date && !m.has(g.config.date)) m.set(g.config.date, g);
  return m;
}

/** Current streak counts back from today (or from yesterday if today is not done yet). */
export function streaks(games: GameRecord[], today: string): { current: number; longest: number } {
  const dates = [...officialDailies(games).keys()].sort();
  const set = new Set(dates);
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of dates) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let current = 0;
  let cursor = set.has(today) ? today : addDays(today, -1);
  while (set.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

const scoredModes = new Set(['daily', 'archive', 'unlimited', 'specialty', 'revision', 'practice']);

export function generalStats(games: GameRecord[], today: string): GeneralStats {
  let questions = 0, correct = 0, carrots = 0, respSum = 0, respN = 0, play = 0, dh = 0;
  const scored = games.filter((g) => scoredModes.has(g.config.mode) && g.runs.length === 7);
  for (const g of games) {
    for (const r of g.runs) {
      if (!runCounts(r)) continue;
      questions++;
      if (r.status === 'correct') correct++;
      carrots += r.points;
      if (r.status === 'correct' && r.responseMs != null) {
        respSum += r.responseMs;
        respN++;
      }
      if (r.darkHorse && r.status === 'correct') dh++;
      play += r.activeMs;
    }
  }
  const s = streaks(games, today);
  return {
    games: games.length,
    dailyGames: games.filter((g) => g.config.mode === 'daily' && g.config.official).length,
    practiceGames: games.filter((g) => !(g.config.mode === 'daily' && g.config.official)).length,
    questions,
    correct,
    carrots,
    accuracy: questions ? correct / questions : 0,
    avgGameScore: scored.length ? scored.reduce((n, g) => n + g.summary.total, 0) / scored.length : 0,
    bestGameScore: scored.reduce((m, g) => Math.max(m, g.summary.total), 0),
    avgResponseMs: respN ? respSum / respN : null,
    totalPlayMs: play,
    currentStreak: s.current,
    longestStreak: s.longest,
    darkHorses: dh,
  };
}

export function allRuns(games: GameRecord[]): { run: QuestionRun; game: GameRecord }[] {
  const out: { run: QuestionRun; game: GameRecord }[] = [];
  for (const g of games) for (const run of g.runs) if (runCounts(run)) out.push({ run, game: g });
  return out;
}

export function specialtyStats(games: GameRecord[], qmap: Map<string, Question>, since = 0): SpecialtyStat[] {
  const by = new Map<string, { runs: QuestionRun[]; ts: number[] }>();
  for (const { run, game } of allRuns(games)) {
    if (game.createdAt < since) continue;
    const q = qmap.get(run.qid);
    if (!q) continue;
    const e = by.get(q.specialty) ?? { runs: [], ts: [] };
    e.runs.push(run);
    e.ts.push(run.startedAt ?? game.createdAt);
    by.set(q.specialty, e);
  }
  const out: SpecialtyStat[] = [];
  for (const [specialty, { runs }] of by) {
    const correct = runs.filter((r) => r.status === 'correct');
    const tiers = Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<Tier, number>;
    for (const r of correct) if (r.tier) tiers[r.tier]++;
    const timed = correct.filter((r) => r.responseMs != null);
    const recent = runs
      .slice()
      .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
      .map((r) => r.qid)
      .filter((id, i, a) => a.indexOf(id) === i)
      .slice(0, 5);
    out.push({
      specialty,
      attempts: runs.length,
      correct: correct.length,
      accuracy: runs.length ? correct.length / runs.length : 0,
      avgScore: runs.length ? runs.reduce((n, r) => n + r.points, 0) / runs.length : 0,
      avgResponseMs: timed.length ? timed.reduce((n, r) => n + (r.responseMs ?? 0), 0) / timed.length : null,
      tiers,
      recent,
    });
  }
  return out.sort((a, b) => b.attempts - a.attempts);
}

export interface KnowledgeProfile {
  strongest: SpecialtyStat[];
  weakest: SpecialtyStat[];
  untested: string[];
  mostImproved: { specialty: string; delta: number; attempts: number }[];
  missedTopics: { tag: string; misses: number }[];
}

export function knowledgeProfile(games: GameRecord[], qmap: Map<string, Question>, allSpecialties: string[], now: number): KnowledgeProfile {
  const stats = specialtyStats(games, qmap);
  const eligible = stats.filter((s) => s.attempts >= MIN_ATTEMPTS_FOR_LABEL);
  const byScore = eligible.slice().sort((a, b) => b.avgScore - a.avgScore);
  const strongest = byScore.slice(0, 3);
  const weakest = byScore.slice(-3).reverse().filter((s) => !strongest.includes(s));
  const tested = new Set(stats.filter((s) => s.attempts >= 3).map((s) => s.specialty));
  const untested = allSpecialties.filter((s) => !tested.has(s));
  // Improvement: compare last 30 days vs before, both with enough attempts.
  const cut = now - 30 * 86400000;
  const recent = new Map(specialtyStats(games, qmap, cut).map((s) => [s.specialty, s]));
  const older = new Map(
    specialtyStats(games.filter((g) => g.createdAt < cut), qmap).map((s) => [s.specialty, s]),
  );
  const mostImproved: KnowledgeProfile['mostImproved'] = [];
  for (const [sp, r] of recent) {
    const o = older.get(sp);
    if (!o || r.attempts < 5 || o.attempts < 5) continue;
    const delta = r.avgScore - o.avgScore;
    if (delta > 0) mostImproved.push({ specialty: sp, delta, attempts: r.attempts + o.attempts });
  }
  mostImproved.sort((a, b) => b.delta - a.delta);
  const tagMiss = new Map<string, number>();
  for (const { run } of allRuns(games)) {
    if (run.status === 'correct') continue;
    const q = qmap.get(run.qid);
    if (!q) continue;
    for (const t of [q.subspecialty, ...q.tags.slice(0, 2)]) tagMiss.set(t, (tagMiss.get(t) ?? 0) + 1);
  }
  const missedTopics = [...tagMiss.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tag, misses]) => ({ tag, misses }));
  return { strongest, weakest, untested, mostImproved: mostImproved.slice(0, 3), missedTopics };
}

/** Daily series for charts: date -> {carrots, questions, correct}. */
export function dailySeries(games: GameRecord[], days: number, today: string, tzDate: (ms: number) => string, filter: (g: GameRecord) => boolean) {
  const out: { date: string; carrots: number; questions: number; correct: number; games: number }[] = [];
  const idx = new Map<string, (typeof out)[number]>();
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const e = { date: d, carrots: 0, questions: 0, correct: 0, games: 0 };
    out.push(e);
    idx.set(d, e);
  }
  for (const g of games) {
    if (!filter(g)) continue;
    const e = idx.get(tzDate(g.finishedAt ?? g.createdAt));
    if (!e) continue;
    e.games++;
    for (const r of g.runs) {
      if (!runCounts(r)) continue;
      e.questions++;
      e.carrots += r.points;
      if (r.status === 'correct') e.correct++;
    }
  }
  return out;
}
