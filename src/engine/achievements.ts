/**
 * Achievements, derived from gameplay records (never stored separately, so
 * they always reflect real play). Each returns the time it was first earned.
 */
import type { GameRecord } from './game.ts';
import { runCounts } from './game.ts';
import type { Question } from './types.ts';
import { addDays } from './dates.ts';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
}

export interface AchievementState extends AchievementDef {
  unlockedAt: number | null;
  progress?: { value: number; target: number };
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-game', name: 'First steps', description: 'Complete your first game.', icon: '🐣' },
  { id: 'first-zebra', name: 'Back from extinction', description: 'Earn your first dodo.', icon: '🦤' },
  { id: 'first-cure', name: 'Vet on call', description: 'Cure a sick bird by solving the vet’s case.', icon: '🩺' },
  { id: 'first-darkhorse', name: 'Rare find', description: 'Give your first rare (✦) answer.', icon: '✦' },
  { id: 'streak-3', name: 'Three in a row', description: 'Complete the daily challenge three days running.', icon: '🔥' },
  { id: 'streak-7', name: 'Week on the wards', description: 'A seven-day daily streak.', icon: '📅' },
  { id: 'streak-30', name: 'Month of rounds', description: 'A thirty-day daily streak.', icon: '🏆' },
  { id: 'perfect', name: 'Professor of the day', description: 'Score 700/700 in a seven-question game.', icon: '🎓' },
  { id: 'correct-100', name: 'Century', description: 'Give 100 correct answers.', icon: '💯' },
  { id: 'correct-1000', name: 'Thousand-answer safari', description: 'Give 1,000 correct answers.', icon: '🌍' },
  { id: 'professor-10', name: 'Deep cuts', description: 'Give 10 Professor-tier answers.', icon: '🔬' },
  { id: 'survival-10', name: 'Survivor', description: 'Answer 10 questions in one Survival run.', icon: '❤️' },
  { id: 'all-animals', name: 'Full aviary', description: 'Collect every bird from Chicken to Cassowary.', icon: '🪺' },
  { id: 'mastery', name: 'Specialty mastery', description: 'Answer 25 questions correctly in one specialty with an average of 50+ seeds.', icon: '⭐' },
];

export function computeAchievements(gamesIn: GameRecord[], qmap: Map<string, Question>, aviary?: { firstCureAt?: number }): AchievementState[] {
  const games = gamesIn.slice().sort((a, b) => (a.finishedAt ?? a.createdAt) - (b.finishedAt ?? b.createdAt));
  const unlocked: Record<string, number> = {};
  const mark = (id: string, t: number) => {
    if (unlocked[id] == null) unlocked[id] = t;
  };
  if (aviary?.firstCureAt) mark('first-cure', aviary.firstCureAt);
  let correct = 0;
  let professor = 0;
  const animals = new Set<string>();
  const dailyDates: string[] = [];
  const spec = new Map<string, { correct: number; points: number; n: number }>();
  for (const g of games) {
    const t = g.finishedAt ?? g.createdAt;
    mark('first-game', t);
    if (g.config.official && g.summary.animal) animals.add(g.summary.animal);
    if (g.config.official && g.summary.animal === 'dodo') mark('first-zebra', t);
    if (g.runs.length === 7 && g.summary.total === 700) mark('perfect', t);
    let survivalCorrect = 0;
    for (const r of g.runs) {
      if (!runCounts(r)) continue;
      const q = qmap.get(r.qid);
      if (q) {
        const e = spec.get(q.specialty) ?? { correct: 0, points: 0, n: 0 };
        e.n++;
        e.points += r.points;
        if (r.status === 'correct') e.correct++;
        spec.set(q.specialty, e);
        if (e.correct >= 25 && e.points / e.n >= 50) mark('mastery', t);
      }
      if (r.status !== 'correct') continue;
      correct++;
      survivalCorrect++;
      if (r.tier === 'Professor') professor++;
      if (r.darkHorse) mark('first-darkhorse', t);
      if (correct === 100) mark('correct-100', t);
      if (correct === 1000) mark('correct-1000', t);
      if (professor === 10) mark('professor-10', t);
    }
    if (g.config.mode === 'survival' && survivalCorrect >= 10) mark('survival-10', t);
    if (['chicken', 'kiwi', 'ostrich', 'peacock', 'dodo', 'cassowary'].every((a) => animals.has(a))) mark('all-animals', t);
    if (g.config.mode === 'daily' && g.config.official && g.config.date && !dailyDates.includes(g.config.date)) {
      dailyDates.push(g.config.date);
      dailyDates.sort();
      let run = 1;
      for (let i = dailyDates.length - 1; i > 0; i--) {
        if (addDays(dailyDates[i - 1], 1) === dailyDates[i]) run++;
        else break;
      }
      // Only count runs ending at the game just played.
      if (dailyDates[dailyDates.length - 1] === g.config.date) {
        if (run >= 3) mark('streak-3', t);
        if (run >= 7) mark('streak-7', t);
        if (run >= 30) mark('streak-30', t);
      }
    }
  }
  const progress: Record<string, { value: number; target: number }> = {
    'correct-100': { value: Math.min(correct, 100), target: 100 },
    'correct-1000': { value: Math.min(correct, 1000), target: 1000 },
    'professor-10': { value: Math.min(professor, 10), target: 10 },
    'all-animals': { value: animals.size, target: 6 },
  };
  return ACHIEVEMENTS.map((a) => ({ ...a, unlockedAt: unlocked[a.id] ?? null, progress: progress[a.id] }));
}
