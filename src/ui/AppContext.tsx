/**
 * Central app state: loads user data from IndexedDB, exposes the merged
 * question bank and persistence-backed actions to every screen.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Question } from '../engine/types.ts';
import { SPECIALTIES } from '../engine/types.ts';
import { lazyLexicon, type Lexicon } from '../engine/match.ts';
import { finishGame, isAbandoned, toRecord, runCounts, type GameRecord, type GameState } from '../engine/game.ts';
import { updateSrs } from '../engine/srs.ts';
import { categoriesOf, themedDailySet } from '../engine/selection.ts';
import { lastSeenFrom } from '../engine/verify.ts';
import { addDays, dateKey } from '../engine/dates.ts';
import { getStore, requestPersistence, type Store } from '../storage/db.ts';
import {
  DEFAULT_SETTINGS, emptyData, loadActiveGame, loadSettings, makeBackup, migrate, saveActiveGame, saveSettings,
  type Backup, type NotebookEntry, type Settings, type UserData,
} from '../storage/model.ts';
import { BUILT_IN, mergeBank } from '../data/bank.ts';
import { EMPTY_AVIARY, type AviaryState } from '../engine/aviary.ts';
import { sync } from '../online/sync.ts';

const KV_KEYS = ['dailySets', 'notebook', 'customQuestions', 'srs', 'meta'] as const;
type KVKey = (typeof KV_KEYS)[number];

export interface AppApi {
  ready: boolean;
  storageKind: string;
  data: UserData;
  settings: Settings;
  bank: Question[];
  qmap: Map<string, Question>;
  lexicon: Lexicon;
  specialtiesInBank: string[];
  today: string;
  tzDate: (ms: number) => string;
  activeGame: GameState | null;
  setActiveGame: (g: GameState | null) => void;
  recordGame: (g: GameState) => Promise<GameRecord>;
  /** End an unfinished game as lost (the player left): unanswered questions score nothing. */
  forfeitGame: () => Promise<GameRecord | null>;
  ensureDailySet: (date: string) => string[];
  officialDaily: (date: string) => GameRecord | undefined;
  updateSettings: (patch: Partial<Settings>) => void;
  addNote: (e: Omit<NotebookEntry, 'id' | 'createdAt'>) => NotebookEntry;
  updateNote: (id: string, patch: Partial<NotebookEntry>) => void;
  removeNote: (id: string) => void;
  upsertQuestions: (qs: Question[]) => Promise<void>;
  removeCustomQuestion: (id: string) => Promise<void>;
  exportBackup: () => Backup;
  restoreBackup: (b: Backup) => Promise<void>;
  resetPractice: () => Promise<void>;
  resetAll: () => Promise<void>;
  markBackedUp: () => void;
  /** Save a mini-game's progress for the day (seeds per round finished so far). */
  saveMiniDay: (game: string, date: string, scores: number[], done: boolean) => void;
  updateAviary: (fn: (a: AviaryState) => Partial<AviaryState>) => void;
  /** Replace everything in this browser (used by account sync; not uploaded again). */
  /** Pass a function to build the new data from the very latest data (e.g. keep a game finished mid-sync). */
  replaceData: (d: UserData | ((current: UserData) => UserData), settings?: Settings) => Promise<void>;
  /** Use the shared official question set for a day, unless that day is already under way. */
  adoptDailySet: (date: string, qids: string[]) => boolean;
}

const Ctx = createContext<AppApi | null>(null);

export function useApp(): AppApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<UserData>(() => emptyData());
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [activeGame, setActive] = useState<GameState | null>(() => loadActiveGame());
  const [now, setNow] = useState(() => Date.now());
  const storeRef = useRef<Store | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Load persisted data once.
  useEffect(() => {
    (async () => {
      const store = await getStore();
      storeRef.current = store;
      const loaded: any = {};
      for (const k of KV_KEYS) loaded[k] = await store.getKV(k);
      const schemaVersion = await store.getKV<number>('schemaVersion');
      const games = await store.allGames<GameRecord>();
      const base = emptyData();
      const merged = migrate({
        schemaVersion: schemaVersion ?? base.schemaVersion,
        games: games.sort((a, b) => a.createdAt - b.createdAt),
        dailySets: loaded.dailySets ?? {},
        notebook: loaded.notebook ?? [],
        customQuestions: loaded.customQuestions ?? [],
        srs: loaded.srs ?? {},
        meta: loaded.meta ?? base.meta,
      });
      if (!loaded.meta) await store.setKV('meta', merged.meta);
      if ((schemaVersion ?? merged.schemaVersion) < merged.schemaVersion) for (const g of merged.games) await store.putGame(g);
      await store.setKV('schemaVersion', merged.schemaVersion);
      setData(merged);
      setReady(true);
      requestPersistence();
    })();
  }, []);

  // Keep "today" fresh across midnight.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    const vis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);

  const tz = settings.timezone;
  const today = dateKey(now, tz);
  const todayRef = useRef(today);
  todayRef.current = today;
  const tzDate = useCallback((ms: number) => dateKey(ms, tz), [tz]);

  const persistKV = useCallback((key: KVKey, value: unknown) => {
    storeRef.current?.setKV(key, value).catch((e) => console.error('save failed', key, e));
    sync.noteKV(key, value);
  }, []);

  const patchData = useCallback(
    (fn: (d: UserData) => Partial<UserData>) => {
      const patch = fn(dataRef.current);
      const next = { ...dataRef.current, ...patch };
      dataRef.current = next;
      setData(next);
      for (const k of Object.keys(patch) as (keyof UserData)[]) {
        if ((KV_KEYS as readonly string[]).includes(k)) persistKV(k as KVKey, next[k]);
      }
      return next;
    },
    [persistKV],
  );

  const bank = useMemo(() => mergeBank(data.customQuestions), [data.customQuestions]);
  const qmap = useMemo(() => new Map(bank.map((q) => [q.id, q])), [bank]);
  const lexicon = useMemo(() => lazyLexicon(bank), [bank]);
  const specialtiesInBank = useMemo(() => SPECIALTIES.filter((s) => bank.some((q) => q.specialty === s && q.reviewStatus !== 'Disabled')), [bank]);

  const activeRef = useRef(activeGame);
  activeRef.current = activeGame;
  const setActiveGame = useCallback((g: GameState | null) => {
    saveActiveGame(g);
    activeRef.current = g;
    setActive(g);
  }, []);

  const recordGame = useCallback(
    async (g: GameState) => {
      const rec = toRecord(g);
      // Update the app first, so results show even if the device's storage is slow or broken.
      patchData((d) => {
        const srs = { ...d.srs };
        for (const r of rec.runs) {
          if (r.startedAt == null && r.attempts.length === 0 && rec.config.mode === 'zen') continue;
          if (!runCounts(r) && r.status === 'correct') continue;
          srs[r.qid] = updateSrs(srs[r.qid], { correct: r.status === 'correct', tier: r.tier }, rec.finishedAt ?? Date.now());
        }
        return { games: [...d.games.filter((x) => x.id !== rec.id), rec], srs };
      });
      sync.noteGame(rec);
      // Save in the background: the results page doesn't need to wait for it.
      void storeRef.current?.putGame(rec).catch((e) => console.error('could not save game', e));
      return rec;
    },
    [patchData],
  );

  const forfeitGame = useCallback(async () => {
    const g = activeRef.current;
    if (!g || g.phase === 'done') return null;
    setActiveGame(null);
    if (g.phase === 'intro') return null; // never started: nothing lost
    // Only today's daily is lost by leaving; any other game counts only once it's finished.
    if (!g.config.official) return null;
    return recordGame(finishGame(g, Date.now()));
  }, [recordGame, setActiveGame]);

  // A game left unfinished (tab closed, page reloaded) is lost, not resumable.
  useEffect(() => {
    if (ready) void forfeitGame();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const ensureDailySet = useCallback(
    (date: string) => {
      const existing = dataRef.current.dailySets[date];
      if (existing?.length) {
        // Past days keep their set, but a retired two-in-one question is swapped for its
        // replacement (replacedBy, or ID-A). The server only hands out one-ask questions, so this agrees with it.
        const d0 = dataRef.current;
        const played = d0.games.some((g) => (g.config.mode === 'daily' || g.config.mode === 'archive') && g.config.date === date);
        const ag = loadActiveGame();
        const underway = !!ag && ag.phase !== 'done' && ag.config.date === date;
        // Sets saved by older versions can span 4-5 topics; an unplayed past day is rebuilt to today's 3-topic shape.
        const oldShape = date < todayRef.current && categoriesOf(existing, qmap).length > 3;
        if (!(oldShape && !played && !underway)) {
          const swapped: string[] = [];
          for (const id of existing) {
            const q = qmap.get(id);
            let next = id;
            if (q?.reviewStatus === 'Disabled') {
              const to = q.replacedBy ?? `${id}-A`;
              if (qmap.has(to) && !existing.includes(to) && !swapped.includes(to)) next = to;
            }
            swapped.push(next);
          }
          if (swapped.join() === existing.join()) return existing;
          patchData((d) => ({ dailySets: { ...d.dailySets, [date]: swapped } }));
          return swapped;
        }
      }
      const history: string[][] = [];
      for (let i = 1; i <= 60; i++) history.push(dataRef.current.dailySets[addDays(date, -i)] ?? []);
      const recent = new Set(history.flat());
      const lastSeen = lastSeenFrom(history, new Map([...qmap].map(([id, q]) => [id, q.category])));
      const pool = BUILT_IN.questions.concat(dataRef.current.customQuestions.filter((q) => !BUILT_IN.questions.some((b) => b.id === q.id))).map((q) => qmap.get(q.id) ?? q).filter((q) => q.reviewStatus !== 'Disabled');
      const ids = themedDailySet(date, pool, recent, lastSeen);
      if (ids.length) patchData((d) => ({ dailySets: { ...d.dailySets, [date]: ids } }));
      return ids;
    },
    [patchData, qmap],
  );

  const officialDaily = useCallback(
    (date: string) => data.games.find((g) => g.config.mode === 'daily' && g.config.official && g.config.date === date),
    [data.games],
  );

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch, sound: { ...s.sound, ...(patch.sound ?? {}) } };
      saveSettings(next);
      sync.noteKV('settings', next);
      return next;
    });
  }, []);

  const addNote = useCallback(
    (e: Omit<NotebookEntry, 'id' | 'createdAt'>) => {
      const entry: NotebookEntry = { ...e, id: `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, createdAt: Date.now() };
      patchData((d) => ({ notebook: [entry, ...d.notebook] }));
      return entry;
    },
    [patchData],
  );
  const updateNote = useCallback(
    (id: string, patch: Partial<NotebookEntry>) => patchData((d) => ({ notebook: d.notebook.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)) })),
    [patchData],
  );
  const removeNote = useCallback((id: string) => patchData((d) => ({ notebook: d.notebook.filter((n) => n.id !== id) })), [patchData]);

  const upsertQuestions = useCallback(
    async (qs: Question[]) => {
      patchData((d) => {
        const byId = new Map(d.customQuestions.map((q) => [q.id, q]));
        for (const q of qs) byId.set(q.id, q);
        return { customQuestions: [...byId.values()] };
      });
    },
    [patchData],
  );
  const removeCustomQuestion = useCallback(
    async (id: string) => patchData((d) => ({ customQuestions: d.customQuestions.filter((q) => q.id !== id) })) && undefined,
    [patchData],
  );

  const exportBackup = useCallback(() => makeBackup(dataRef.current, settings, activeGame), [settings, activeGame]);

  const writeAll = useCallback(async (d: UserData) => {
    const store = storeRef.current!;
    await store.clearAll();
    for (const g of d.games) await store.putGame(g);
    for (const k of KV_KEYS) await store.setKV(k, d[k]);
    await store.setKV('schemaVersion', d.schemaVersion);
  }, []);

  /** Tell the account about a wholesale change made in this browser. */
  const noteReplaced = useCallback((before: UserData, after: UserData, settings?: Settings) => {
    const keep = new Set(after.games.map((g) => g.id));
    sync.noteDeletedGames(before.games.filter((g) => !keep.has(g.id)).map((g) => g.id));
    for (const g of after.games) sync.noteGame(g);
    for (const k of KV_KEYS) sync.noteKV(k, after[k]);
    if (settings) sync.noteKV('settings', settings);
  }, []);

  const restoreBackup = useCallback(
    async (b: Backup) => {
      const d = migrate(b.data);
      noteReplaced(dataRef.current, d, b.settings);
      await writeAll(d);
      dataRef.current = d;
      setData(d);
      saveSettings(b.settings);
      setSettings(b.settings);
      setActiveGame(b.activeGame ?? null);
    },
    [writeAll, setActiveGame, noteReplaced],
  );

  const replaceData = useCallback(
    async (input: UserData | ((current: UserData) => UserData), s?: Settings) => {
      // Update the app first, from the latest data, then save; nothing can slip in between.
      const d = typeof input === 'function' ? input(dataRef.current) : input;
      if (d !== dataRef.current) {
        dataRef.current = d;
        setData(d);
        await writeAll(d);
      }
      if (s) {
        const next = { ...DEFAULT_SETTINGS, ...s, sound: { ...DEFAULT_SETTINGS.sound, ...(s.sound ?? {}) } };
        if (!next.themeChosen) next.theme = 'light';
        saveSettings(next);
        setSettings(next);
      }
    },
    [writeAll],
  );

  const adoptDailySet = useCallback(
    (date: string, qids: string[]) => {
      const d = dataRef.current;
      if (!qids.length || !qids.every((id) => qmap.has(id))) return false;
      if ((d.dailySets[date] ?? []).join() === qids.join()) return true;
      const played = d.games.some((g) => (g.config.mode === 'daily' || g.config.mode === 'archive') && g.config.date === date && g.config.official);
      const ag = loadActiveGame();
      const underway = !!ag && ag.phase !== 'done' && ag.config.date === date && (ag.config.mode === 'daily' || ag.config.mode === 'archive');
      if (played || underway) return false;
      patchData((x) => ({ dailySets: { ...x.dailySets, [date]: qids } }));
      return true;
    },
    [patchData, qmap],
  );

  const resetPractice = useCallback(async () => {
    const keep = dataRef.current.games.filter((g) => g.config.mode === 'daily' && g.config.official);
    const store = storeRef.current!;
    for (const g of dataRef.current.games) if (!keep.includes(g)) await store.deleteGame(g.id);
    sync.noteDeletedGames(dataRef.current.games.filter((g) => !keep.includes(g)).map((g) => g.id));
    patchData(() => ({ games: keep }));
  }, [patchData]);

  // Drop past-day games that were left part-way under the old rules (they showed as all skipped).
  useEffect(() => {
    if (!ready) return;
    const gone = dataRef.current.games.filter(isAbandoned);
    if (!gone.length) return;
    void (async () => {
      for (const g of gone) await storeRef.current!.deleteGame(g.id);
      sync.noteDeletedGames(gone.map((g) => g.id));
      patchData((d) => ({ games: d.games.filter((g) => !isAbandoned(g)) }));
    })();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetAll = useCallback(async () => {
    const d = emptyData();
    noteReplaced(dataRef.current, d);
    await writeAll(d);
    dataRef.current = d;
    setData(d);
    setActiveGame(null);
  }, [writeAll, setActiveGame, noteReplaced]);

  const markBackedUp = useCallback(() => patchData((d) => ({ meta: { ...d.meta, lastBackupAt: Date.now() } })), [patchData]);

  const saveMiniDay = useCallback(
    (game: string, date: string, scores: number[], done: boolean) =>
      patchData((d) => {
        const m = { ...(d.meta.minigames ?? {}) };
        const prev = m[game] ?? { played: 0, best: 0, total: 0, lastPlayed: 0 };
        const sum = scores.reduce((a, b) => a + b, 0);
        const finishing = done && !(prev.day?.date === date && prev.day.done);
        m[game] = {
          ...prev,
          day: { date, scores, done },
          ...(finishing ? { played: prev.played + 1, best: Math.max(prev.best, sum), total: prev.total + sum, lastPlayed: Date.now() } : {}),
        };
        return { meta: { ...d.meta, minigames: m } };
      }),
    [patchData],
  );

  const updateAviary = useCallback(
    (fn: (a: AviaryState) => Partial<AviaryState>) =>
      patchData((d) => {
        const cur = { ...EMPTY_AVIARY, ...(d.meta.aviary ?? {}) };
        return { meta: { ...d.meta, aviary: { ...cur, ...fn(cur) } } };
      }),
    [patchData],
  );

  const api: AppApi = {
    ready, storageKind: storeRef.current?.kind ?? 'loading', data, settings, bank, qmap, lexicon, specialtiesInBank, today, tzDate,
    activeGame, setActiveGame, recordGame, forfeitGame, ensureDailySet, officialDaily, updateSettings, addNote, updateNote, removeNote,
    upsertQuestions, removeCustomQuestion, exportBackup, restoreBackup, resetPractice, resetAll, markBackedUp, saveMiniDay, updateAviary,
    replaceData, adoptDailySet,
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
