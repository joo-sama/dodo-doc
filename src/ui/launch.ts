/** Helpers that build a new game from the current app state. */
import { createGame, startQuestion, type GameConfig, type GameState } from '../engine/game.ts';
import { isDailyPrompt, selectQuestions, survivalNext, type QuestionHistory } from '../engine/selection.ts';
import { revisionSet } from '../engine/srs.ts';
import { specialtyStats } from '../engine/stats.ts';
import type { AppApi } from './AppContext.tsx';
import type { Difficulty } from '../engine/types.ts';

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

export function launchDaily(api: AppApi, date = api.today): LaunchResult {
  const ids = api.ensureDailySet(date);
  const official = date === api.today && !api.officialDaily(date);
  const mode = date === api.today ? 'daily' : 'archive';
  return launch(api, base(api, { mode, official, date, label: official ? 'Daily Challenge' : date === api.today ? 'Daily Challenge (practice replay)' : `Archive · ${date}` }), ids);
}

export function launchUnlimited(api: AppApi): LaunchResult {
  const s = api.settings;
  // Unlimited uses the broad daily-style prompts once there are enough of them.
  const prompts = api.bank.filter(isDailyPrompt);
  const sel = selectQuestions(prompts.length >= 21 ? prompts : api.bank, historyOf(api), { count: 7, difficulty: 'Mixed' });
  return launch(api, base(api, { mode: 'unlimited', timeLimit: s.timeLimit || 30, explanations: 'end', allowPause: s.allowPause, label: 'Unlimited Play' }), sel.ids);
}

export interface SpecialtyOptions {
  specialties: string[];
  count: number;
  difficulty: Difficulty | 'Mixed';
  timeLimit: number | null;
  explanations: 'immediate' | 'end';
}

export function previewSpecialty(api: AppApi, o: SpecialtyOptions) {
  return selectQuestions(api.bank, historyOf(api), { count: o.count, specialties: o.specialties, difficulty: o.difficulty });
}

export function launchSpecialty(api: AppApi, o: SpecialtyOptions, allowShort = false): LaunchResult {
  const sel = previewSpecialty(api, o);
  if (sel.shortfall && !allowShort) return { ok: false, message: `Only ${sel.shortfall.available} questions match.`, available: sel.shortfall.available };
  return launch(api, base(api, { mode: 'specialty', timeLimit: o.timeLimit, explanations: o.explanations, allowPause: api.settings.allowPause, specialties: o.specialties, difficulty: o.difficulty, label: o.specialties.length === 1 ? o.specialties[0] : 'Specialty Challenge' }), sel.ids);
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

export function revisionCandidates(api: AppApi, count = 7) {
  const bookmarked = new Set(api.data.notebook.filter((n) => n.type === 'bookmark' && n.qid).map((n) => n.qid!));
  const spec: Record<string, { accuracy: number; attempts: number }> = {};
  for (const s of specialtyStats(api.data.games, api.qmap)) spec[s.specialty] = { accuracy: s.accuracy, attempts: s.attempts };
  return revisionSet({ pool: api.bank, srs: api.data.srs, bookmarked, specialtyAccuracy: spec, now: Date.now(), count });
}

export function launchRevision(api: AppApi, count = 7): LaunchResult {
  const { ids } = revisionCandidates(api, count);
  if (!ids.length) return { ok: false, message: 'Nothing to revise yet. Play a few games first, or bookmark questions.' };
  return launch(api, base(api, { mode: 'revision', timeLimit: api.settings.timeLimit || 30, explanations: 'end', allowPause: true, label: 'Revision' }), ids);
}

/** Practise an explicit list of questions (missed questions, notebook items). */
export function launchPractice(api: AppApi, ids: string[], label = 'Practice', timed = true): LaunchResult {
  const valid = ids.filter((id) => api.qmap.get(id) && api.qmap.get(id)!.reviewStatus !== 'Disabled');
  return launch(api, base(api, { mode: 'practice', timeLimit: timed ? api.settings.timeLimit || 30 : null, allowPause: true, allowHints: !timed, allowReveal: !timed, label }), [...new Set(valid)]);
}

/** Zen starts with the first question already open (no intro needed). */
export function openZen(g: GameState): GameState {
  return startQuestion(g, Date.now());
}
