import { animalForScore } from '../engine/scoring.ts';
/** Persisted user data model, settings, migrations and backups. */
import type { GameRecord, GameState } from '../engine/game.ts';
import type { Question } from '../engine/types.ts';
import type { SrsItem } from '../engine/srs.ts';
import { APP } from '../config.ts';
import { DEFAULT_TIMEZONE } from '../engine/dates.ts';
import type { AviaryState } from '../engine/aviary.ts';

export const SCHEMA_VERSION = 3;

export type NotebookType = 'bookmark' | 'fact' | 'note' | 'flag' | 'unrecognized';

export interface NotebookEntry {
  id: string;
  type: NotebookType;
  qid?: string;
  /** For answer bookmarks / facts. */
  answerIndex?: number;
  /** Attempted answer text (unrecognised) or free text. */
  text?: string;
  /** Player's own note. */
  note?: string;
  /** Flag reason category. */
  reason?: string;
  status?: 'open' | 'resolved' | 'dismissed';
  createdAt: number;
  updatedAt?: number;
}

export interface Meta {
  firstLaunch: number;
  lastBackupAt?: number;
  seenAchievements?: string[];
  /** Mini-game records: game id -> stats. */
  minigames?: Record<string, { played: number; best: number; total: number; lastPlayed: number; day?: { date: string; scores: number[]; done: boolean } }>;
  /** Home-screen aviary: feeding counts. */
  aviary?: AviaryState;
}

export interface UserData {
  schemaVersion: number;
  games: GameRecord[];
  dailySets: Record<string, string[]>;
  notebook: NotebookEntry[];
  customQuestions: Question[];
  srs: Record<string, SrsItem>;
  meta: Meta;
}

export interface Settings {
  timeLimit: number;
  gameLength: number;
  difficulty: 'Mixed' | 'Basic' | 'Intermediate' | 'Advanced';
  preferredSpecialties: string[];
  autoAdvance: boolean;
  explanations: 'immediate' | 'end';
  allowPause: boolean;
  hints: boolean;
  theme: 'system' | 'light' | 'dark';
  /** Set once the player picks a theme; until then the app stays light. */
  themeChosen?: boolean;
  textSize: 'small' | 'medium' | 'large' | 'xlarge';
  reducedMotion: 'system' | 'on' | 'off';
  sound: { correct: boolean; incorrect: boolean; countdown: boolean; reward: boolean; muted: boolean };
  spelling: 'british' | 'american';
  timezone: string;
}

export const DEFAULT_SETTINGS: Settings = {
  timeLimit: 30,
  gameLength: 7,
  difficulty: 'Mixed',
  preferredSpecialties: [],
  autoAdvance: false,
  explanations: 'immediate',
  allowPause: true,
  hints: true,
  theme: 'light',
  textSize: 'medium',
  reducedMotion: 'system',
  sound: { correct: true, incorrect: true, countdown: true, reward: true, muted: false },
  spelling: 'british',
  timezone: DEFAULT_TIMEZONE,
};

export function emptyData(now = Date.now()): UserData {
  return {
    schemaVersion: SCHEMA_VERSION,
    games: [],
    dailySets: {},
    notebook: [],
    customQuestions: [],
    srs: {},
    meta: { firstLaunch: now },
  };
}

/**
 * Migrations: each step upgrades data from version n to n+1.
 * Add new steps here when the schema changes; never drop user fields.
 */
const MIGRATIONS: Record<number, (d: any) => any> = {
  // v1 -> v2: animal rewards became birds.
  1: (d) => {
    const map: Record<string, string> = { mule: 'chicken', donkey: 'kiwi', horse: 'ostrich', okapi: 'peacock', zebra: 'dodo' };
    const games = (d.games ?? []).map((g: any) => (g?.summary?.animal && map[g.summary.animal] ? { ...g, summary: { ...g.summary, animal: map[g.summary.animal] } } : g));
    return { ...d, games, schemaVersion: 2 };
  },
  // v2 -> v3: the birds became chicken, duck, goose, swan and black swan. Re-award from each score.
  2: (d) => {
    const games = (d.games ?? []).map((g: any) => {
      if (!g?.summary?.animal) return g;
      const n = Number(g.summary.normalized ?? g.summary.total ?? 0);
      return { ...g, summary: { ...g.summary, animal: animalForScore(n)?.id ?? null } };
    });
    return { ...d, games, schemaVersion: 3 };
  },
};

export function migrate(d: any): UserData {
  let data = { ...emptyData(), ...d };
  let v = Number(data.schemaVersion) || 1;
  while (v < SCHEMA_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) break;
    data = step(data);
    v = data.schemaVersion;
  }
  data.schemaVersion = Math.max(v, SCHEMA_VERSION);
  return data as UserData;
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(`${APP.storageKey}:settings`);
    if (!raw) return DEFAULT_SETTINGS;
    const s = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...s, sound: { ...DEFAULT_SETTINGS.sound, ...(s.sound ?? {}) } };
    // Light until the player chooses otherwise in settings.
    if (!merged.themeChosen) merged.theme = 'light';
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(`${APP.storageKey}:settings`, JSON.stringify(s));
  } catch {
    /* storage full or blocked */
  }
}

const ACTIVE_KEY = `${APP.storageKey}:activeGame`;

/** The in-progress game is mirrored synchronously to localStorage for refresh safety. */
export function loadActiveGame(): GameState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    return null;
  }
}

export function saveActiveGame(g: GameState | null) {
  try {
    if (g) localStorage.setItem(ACTIVE_KEY, JSON.stringify(g));
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* ignore */
  }
}

export interface Backup {
  app: string;
  kind: 'backup';
  schemaVersion: number;
  exportedAt: string;
  settings: Settings;
  activeGame: GameState | null;
  data: UserData;
}

export function makeBackup(data: UserData, settings: Settings, activeGame: GameState | null): Backup {
  return { app: APP.storageKey, kind: 'backup', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), settings, activeGame, data };
}

export interface BackupCheck {
  ok: boolean;
  error?: string;
  backup?: Backup;
  summary?: { games: number; notebook: number; customQuestions: number; exportedAt: string };
}

export function checkBackup(text: string): BackupCheck {
  let b: any;
  try {
    b = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  if (!b || b.kind !== 'backup' || typeof b.data !== 'object') return { ok: false, error: 'This is not a Fledged backup file.' };
  if (b.app !== APP.storageKey) return { ok: false, error: `Backup is from a different app ("${b.app}").` };
  if (Number(b.schemaVersion) > SCHEMA_VERSION) return { ok: false, error: 'Backup was made by a newer version of the app. Update first.' };
  const d = b.data;
  if (!Array.isArray(d.games) || !Array.isArray(d.notebook) || typeof d.dailySets !== 'object') return { ok: false, error: 'Backup is missing required sections.' };
  if (d.games.some((g: any) => !g || typeof g.id !== 'string' || !Array.isArray(g.runs) || !g.summary)) return { ok: false, error: 'Backup contains malformed game records.' };
  return {
    ok: true,
    backup: { ...b, data: migrate(d), settings: { ...DEFAULT_SETTINGS, ...(b.settings ?? {}) } },
    summary: { games: d.games.length, notebook: d.notebook.length, customQuestions: (d.customQuestions ?? []).length, exportedAt: b.exportedAt },
  };
}
