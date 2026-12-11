/** Helpers that build a new game from the current app state. */
import { createGame, startQuestion, type GameConfig, type GameState } from '../engine/game.ts';
import { selectQuestions, survivalNext, type QuestionHistory } from '../engine/selection.ts';
import type { AppApi } from './AppContext.tsx';
import { addDays } from '../engine/dates.ts';
import { APP } from '../config.ts';

export function historyOf(api: AppApi): QuestionHistory {
  const lastSeen: Record<string, number> = {};
  const seenCount: Record<string, number> = {};
  for (const g of api.data.games) {
    for (const r of g.runs) {
      const t = r.startedAt ?? g.createdAt;
      if (!lastSeen[r.qid] || lastSeen[r.qid] < t) lastSeen[r.qid] = t;
      seenCount[r.qid] = (seenCount[r.qid] ?? 0) + 1;
    }
  }
  return { lastSeen, seenCount };
}

function base(api: AppApi, over: Partial<GameConfig> & Pick<GameConfig, 'mode'>): GameConfig {
  return {
    official: false,
    timeLimit: 30,
    explanations: 'end',
    allowPause: false,
    allowHints: false,
    allowReveal: false,
    ...over,
  };
}

export type LaunchResult = { ok: true; game: GameState } | { ok: false; message: string; available?: number };

function launch(api: AppApi, cfg: GameConfig, ids: string[]): LaunchResult {
  if (!ids.length) return { ok: false, message: 'No questions are available for this selection.' };
  const g = createGame(cfg, ids, Date.now());
  api.setActiveGame(g);
  return { ok: true, game: g };
}

/** How many past days can be replayed (the daily itself is always free). */
export const PAST_DAYS = 30;

/** The oldest day that can still be played. */
export function oldestPlayable(today: string): string {
  const back = addDays(today, -PAST_DAYS);
  return back > APP.archiveStart ? back : APP.archiveStart;
}

export function launchDaily(api: AppApi, date = api.today): LaunchResult {
  if (date > api.today) return { ok: false, message: 'That day hasn’t happened yet. Come back tomorrow!' };
  if (date < oldestPlayable(api.today)) return { ok: false, message: `Only the last ${PAST_DAYS} days can be played.` };
  const ids = api.ensureDailySet(date);
  const official = date === api.today && !api.officialDaily(date);
  const mode = date === api.today ? 'daily' : 'archive';
  return launch(api, base(api, { mode, official, date, label: official ? 'Daily Challenge' : date === api.today ? 'Daily Challenge (practice replay)' : `Archive · ${date}` }), ids);
}

export function launchZen(api: AppApi, specialties: string[] = [], count = 10): LaunchResult {
  const sel = selectQuestions(api.bank, historyOf(api), { count, specialties });
  return launch(api, base(api, { mode: 'zen', timeLimit: null, allowHints: api.settings.hints, allowReveal: true, label: 'Zen Mode' }), sel.ids);
}

export function launchSurvival(api: AppApi): LaunchResult {
  const id = survivalNext(api.bank, historyOf(api), new Set(), 0);
  return launch(api, base(api, { mode: 'survival', lives: 3, label: 'Survival' }), id ? [id] : []);
}

export function nextSurvivalId(api: AppApi, g: GameState): string | null {
  const used = new Set(g.runs.map((r) => r.qid));
  const answered = g.runs.filter((r) => r.status === 'correct').length;
  return survivalNext(api.bank, historyOf(api), used, answered);
}

/** Practise an explicit list of questions (missed questions, notebook items). */
export function launchPractice(api: AppApi, ids: string[], label = 'Practice', timed = true): LaunchResult {
  const valid = ids.filter((id) => api.qmap.get(id) && api.qmap.get(id)!.reviewStatus !== 'Disabled');
  return launch(api, base(api, { mode: 'practice', timeLimit: timed ? 30 : null, allowPause: true, allowHints: !timed, allowReveal: !timed, label }), [...new Set(valid)]);
}

/** Zen starts with the first question already open (no intro needed). */
export function openZen(g: GameState): GameState {
  return startQuestion(g, Date.now());
}
