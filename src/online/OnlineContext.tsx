/**
 * Optional online layer: login, account sync, the shared daily question set
 * and the friends leaderboard. Guests never touch the network except to fetch
 * the day's shared question list, and the app still works when that fails.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { User } from '@supabase/supabase-js';
import { useApp } from '../ui/AppContext.tsx';
import { supabase, siteAddress, errorText } from './client.ts';
import { sync, localOwner, setLocalOwner, type RemoteKey, type SyncStatus } from './sync.ts';
import { mergeGames, mergeSrs, mergeUserData, sameJson, SYNCED_KEYS, dedupeOfficialDailies } from './merge.ts';
import { emptyData, migrate, type Settings, type UserData } from '../storage/model.ts';
import { isAbandoned, type GameRecord } from '../engine/game.ts';
import { addDays } from '../engine/dates.ts';
import { navigate } from '../ui/router.ts';
import { updateIfNewer } from '../update.ts';

const goToAccount = () => navigate('/account', true);
/** Set when someone asks for a reset email, so the link that comes back is treated as a reset. */
const RESET_KEY = 'fledged:passwordReset';
const resetPending = () => {
  try { const t = Number(localStorage.getItem(RESET_KEY)); return t > 0 && Date.now() - t < 2 * 3600_000; } catch { return false; }
};
const clearResetPending = () => { try { localStorage.removeItem(RESET_KEY); } catch { /* ignore */ } };


// Remembers which day sets came from the server, so a day can still be played offline.
const SERVER_SETS_KEY = 'fledged:serverSets';
function readServerSets(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SERVER_SETS_KEY) ?? '{}') ?? {}; } catch { return {}; }
}
function rememberServerSet(date: string, qids: string[]) {
  try {
    const all = readServerSets();
    all[date] = qids.join();
    const keep = Object.keys(all).sort().slice(-40);
    localStorage.setItem(SERVER_SETS_KEY, JSON.stringify(Object.fromEntries(keep.map((k) => [k, all[k]]))));
  } catch { /* storage unavailable */ }
}
function serverSetMatches(date: string, qids: string[]): boolean {
  return readServerSets()[date] === qids.join();
}

export interface Group {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
}

export interface BoardRow {
  user_id: string;
  display_name: string;
  score: number | null;
  correct: number | null;
  bird: string | null;
  rare: boolean;
  week_total: number;
  streak: number;
  is_me: boolean;
}

export type Submission =
  | { state: 'posted'; score: number; bird: string | null; rare: boolean; rejected?: number }
  | { state: 'refused'; message: string };

export interface OnlineApi {
  /** 'loading' until the saved login has been checked. */
  status: 'loading' | 'guest' | 'in';
  user: User | null;
  displayName: string;
  syncStatus: SyncStatus;
  syncError: string | null;
  syncing: boolean;
  submissions: Record<string, Submission>;
  signUp: (email: string, password: string, name: string) => Promise<{ needsConfirm: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  rename: (name: string) => Promise<void>;
  /** A message for the login form after an email link (e.g. "Your email is confirmed"). */
  authNotice: string | null;
  clearAuthNotice: () => void;
  /** True after a password-reset link logged the player in: show the new-password form. */
  recovery: boolean;
  requestPasswordReset: (email: string) => Promise<void>;
  setNewPassword: (password: string) => Promise<void>;
  groups: () => Promise<Group[]>;
  createGroup: (name: string) => Promise<Group>;
  joinGroup: (code: string) => Promise<Group>;
  leaveGroup: (id: string) => Promise<void>;
  board: (groupId: string, date: string) => Promise<BoardRow[]>;
  /** Waits (a few seconds at most) for the day's official questions from the server. */
  /** Loads the server's official questions for a day; false if they couldn't be loaded. */
  dailySetReady: (date: string) => Promise<boolean>;
}

const Ctx = createContext<OnlineApi | null>(null);
export function useOnline(): OnlineApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useOnline outside provider');
  return c;
}

const SUBMIT_KEY = (uid: string) => `medsafari:submitted:${uid}`;
const readSubmissions = (uid: string): Record<string, Submission> => {
  try {
    return JSON.parse(localStorage.getItem(SUBMIT_KEY(uid)) ?? '{}');
  } catch {
    return {};
  }
};

/** The words the player typed for each question of an official daily. */
export function claimsFor(rec: GameRecord) {
  return rec.runs.map((r) => {
    if (r.status !== 'correct' || r.answerIndex == null) return { qid: r.qid, answerIndex: null };
    const a = [...r.attempts].reverse().find((x) => (x.kind === 'accepted' || x.kind === 'chosen') && x.answerIndex === r.answerIndex);
    return { qid: r.qid, answerIndex: r.answerIndex, text: a?.text ?? r.answerText ?? '', chosen: a?.kind === 'chosen' };
  });
}

export function OnlineProvider({ children }: { children: React.ReactNode }) {
  const api = useApp();
  const apiRef = useRef(api);
  apiRef.current = api;
  const [status, setStatus] = useState<OnlineApi['status']>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [submissions, setSubmissions] = useState<Record<string, Submission>>({});
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);
  const [recovery, setRecovery] = useState(false);
  const syncStatus = useSyncExternalStore((f) => sync.subscribe(f), () => sync.status);
  const syncError = useSyncExternalStore((f) => sync.subscribe(f), () => sync.lastError);
  const busy = useRef(false);
  const lastPull = useRef(0);

  /** Bring this browser and the account into line. */
  const reconcile = useCallback(async (uid: string) => {
    if (busy.current) return;
    busy.current = true;
    setSyncing(true);
    try {
      const a = apiRef.current;
      const remote = await sync.pull(uid);
      const owner = localOwner();
      const rv = <T,>(k: RemoteKey) => remote.kv[k]?.value as T | undefined;
      const remoteData: Partial<UserData> = {
        games: remote.games,
        dailySets: rv('dailySets'),
        notebook: rv('notebook'),
        customQuestions: rv('customQuestions'),
        srs: rv('srs'),
        meta: rv('meta'),
      };
      let next: UserData;
      let settings: Settings | undefined;
      if (owner === uid) {
        // Returning: take any key another device changed since we last saw it.
        const known = sync.known(uid);
        next = { ...a.data, games: dedupeOfficialDailies(mergeGames(a.data.games, remote.games)).games };
        for (const k of SYNCED_KEYS) {
          const r = remote.kv[k];
          if (r && r.updatedAt !== known[k] && !sync.isDirty(k)) (next as any)[k] = r.value;
        }
        const rs = remote.kv.settings;
        if (rs && rs.updatedAt !== known.settings && !sync.isDirty('settings')) settings = rs.value as Settings;
      } else if (!owner) {
        // First login on this device: combine guest progress with the account.
        next = mergeUserData(a.data, remoteData);
        settings = (rv<Settings>('settings') ?? undefined);
      } else {
        // Someone else's progress is here (an earlier log-out failed): don't mix it in.
        next = migrate({ ...emptyData(), ...Object.fromEntries(Object.entries(remoteData).filter(([, v]) => v != null)) });
        settings = rv<Settings>('settings');
      }
      next = migrate(next);
      for (const k of [...SYNCED_KEYS, 'settings'] as RemoteKey[]) {
        const r = remote.kv[k];
        if (r) sync.setKnown(uid, k, r.updatedAt);
      }
      const changedLocally = owner !== uid || !sameJson(next, a.data) || !!settings;
      // A game finished while we were pulling isn't in `next`: fold the latest local games back in.
      const merged = next;
      let changed = changedLocally;
      const keepLatest = (cur: UserData): UserData => {
        const out = owner === uid || !owner
          ? { ...merged, games: dedupeOfficialDailies(mergeGames(merged.games, cur.games)).games.filter((g) => !isAbandoned(g)), srs: mergeSrs(merged.srs, cur.srs) }
          : merged;
        if (!sameJson(out, cur)) changed = true;
        next = out;
        return out;
      };
      await a.replaceData((cur) => {
        const out = keepLatest(cur);
        return changed ? out : cur;
      }, settings);
      setLocalOwner(uid);
      sync.start(uid);
      // Upload whatever the account is missing.
      const remoteGames = new Map(remote.games.map((g) => [g.id, g]));
      sync.noteDeletedGames(remote.games.filter(isAbandoned).map((g) => g.id));
      for (const g of next.games) if (!sameJson(remoteGames.get(g.id), g)) sync.noteGame(g);
      for (const k of SYNCED_KEYS) if (!remote.kv[k] || !sameJson(remote.kv[k]!.value, next[k])) sync.noteKV(k, next[k]);
      if (!remote.kv.settings) sync.noteKV('settings', settings ?? a.settings);
      await sync.flush();
      lastPull.current = Date.now();
    } catch (e) {
      console.error('sync failed', e);
      if (localOwner() === uid) sync.start(uid);
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  }, []);

  // Login state.
  useEffect(() => {
    if (!api.ready) return;
    const db = supabase();
    let current: string | null = null;
    const apply = (u: User | null) => {
      setUser(u);
      setStatus(u ? 'in' : 'guest');
      if (u && u.id !== current) {
        current = u.id;
        // Already this account's progress here: record changes right away, even mid-pull.
        if (localOwner() === u.id) sync.start(u.id);
        setSubmissions(readSubmissions(u.id));
        void reconcile(u.id);
        void db.from('profiles').select('display_name').eq('id', u.id).maybeSingle().then(({ data }) => setDisplayName(data?.display_name ?? ''));
      }
      if (!u) {
        current = null;
        sync.stop();
      }
    };
    // An email link or Google sign-in comes back with ?code=… (or ?error=…). Swap the code for a
    // login here, then tidy the address bar. The swap only works in the browser that asked for it,
    // so a confirmation link opened elsewhere (e.g. inside a mail app) confirms the email but can't
    // log in: say so and show the login form instead of leaving the player as a silent guest.
    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    // Email links built as ?token_hash=…&type=… work in any browser (no PKCE verifier needed).
    const tokenHash = params.get('token_hash');
    const linkType = params.get('type');
    const failed = params.get('error_description') || params.get('error');
    if (code || failed || tokenHash) history.replaceState(null, '', `${location.pathname}${location.hash}`);
    const isReset = linkType === 'recovery' || ((code || failed) && resetPending());
    const linkFailed = () => {
      setAuthNotice(isReset
        ? 'That reset link has expired or was already used. Tap Forgot password? to get a new one.'
        : tokenHash ? 'That link has expired or was already used. Log in, or sign up again.' : 'Your email is confirmed. Log in to finish.');
      goToAccount();
    };
    const linked = () => { if (isReset) { clearResetPending(); setRecovery(true); goToAccount(); } };
    const exchange = tokenHash
      ? db.auth.verifyOtp({ token_hash: tokenHash, type: linkType === 'recovery' ? 'recovery' : 'email' })
          .then(({ error }) => (error ? linkFailed() : linked()), linkFailed)
      : code
      ? db.auth.exchangeCodeForSession(code).then(({ error }) => (error ? linkFailed() : linked()), linkFailed)
      : Promise.resolve();
    if (failed) {
      setAuthNotice(/expired|invalid/i.test(failed) ? 'That link has expired or was already used. Try again.' : 'That link didn’t work. Try again.');
      goToAccount();
    }
    void exchange.then(() => db.auth.getSession()).then(({ data }) => apply(data.session?.user ?? null));
    const { data: sub } = db.auth.onAuthStateChange((e, session) => {
      if (e === 'PASSWORD_RECOVERY') { clearResetPending(); setRecovery(true); goToAccount(); }
      apply(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [api.ready, reconcile]);

  // Pick up changes from other devices when the tab comes back.
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === 'visible' && user && Date.now() - lastPull.current > 30000) void reconcile(user.id);
      if (document.visibilityState === 'hidden') void sync.flush();
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [user, reconcile]);

  // Everyone plays the same official questions each day: they come from the server.
  const setLoads = useRef(new Map<string, Promise<boolean>>());
  const loadServerSet = useCallback((date: string): Promise<boolean> => {
    const hit = setLoads.current.get(date);
    if (hit) return hit;
    const p = (async () => {
      try {
        const db = supabase();
        const row = await db.from('daily_sets').select('qids').eq('date', date).maybeSingle();
        let qids = row.data?.qids as string[] | undefined;
        if (!qids) {
          const res = await db.functions.invoke('daily', { body: { action: 'set', date } });
          qids = res.data?.qids;
        }
        if (!qids?.length) throw new Error('no set');
        // Questions this copy of the app doesn't know mean a newer version is out: load it.
        if (!qids.every((id) => apiRef.current.qmap.has(id))) {
          await updateIfNewer();
          throw new Error('unknown questions');
        }
        apiRef.current.adoptDailySet(date, qids);
        rememberServerSet(date, qids);
        return true;
      } catch {
        setLoads.current.delete(date); // offline or failed: try again next time
        return false;
      }
    })();
    setLoads.current.set(date, p);
    return p;
  }, []);
  useEffect(() => {
    if (!api.ready) return;
    // Today first, then tomorrow (only its categories are shown, as a preview).
    void loadServerSet(api.today).then(() => loadServerSet(addDays(api.today, 1)));
  }, [api.ready, api.today, loadServerSet]);
  const dailySetReady = useCallback(
    async (date: string) => {
      const ok = await Promise.race([loadServerSet(date), new Promise<boolean>((r) => setTimeout(() => r(false), 10000))]);
      if (ok) return true;
      // Offline: fine if the set saved here is the one the server gave earlier.
      const local = apiRef.current.data.dailySets[date] ?? [];
      return local.length > 0 && serverSetMatches(date, local);
    },
    [loadServerSet],
  );

  // Post official daily results to the leaderboard (server re-scores them).
  const submitting = useRef(new Set<string>());
  useEffect(() => {
    if (!user || syncing) return;
    const uid = user.id;
    const recent = new Set([api.today, addDays(api.today, -1)]);
    const due = api.data.games.filter((g) => g.config.mode === 'daily' && g.config.official && g.config.date && recent.has(g.config.date) && !submissions[g.config.date] && !submitting.current.has(g.config.date));
    for (const g of due) {
      const date = g.config.date!;
      submitting.current.add(date);
      supabase()
        .functions.invoke('daily', { body: { action: 'submit', date, runs: claimsFor(g) } })
        .then(async ({ data, error }) => {
          let result: Submission | null = null;
          if (data && !error) {
            result = data.already && data.score == null ? { state: 'posted', score: g.summary.total, bird: g.summary.animal, rare: g.summary.darkHorse } : { state: 'posted', score: data.score, bird: data.bird, rare: data.rare, rejected: data.rejected };
          } else if (error) {
            const status = (error as any).context?.status as number | undefined;
            let message = 'Could not post this score.';
            try {
              message = (await (error as any).context.json()).error ?? message;
            } catch {
              /* keep default */
            }
            if (status && status >= 400 && status < 500 && status !== 401) result = { state: 'refused', message };
          }
          if (result) {
            setSubmissions((s) => {
              const next = { ...s, [date]: result! };
              try {
                localStorage.setItem(SUBMIT_KEY(uid), JSON.stringify(next));
              } catch {
                /* ignore */
              }
              return next;
            });
          }
        })
        .finally(() => submitting.current.delete(date));
    }
  }, [user, syncing, api.data.games, api.today, submissions]);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    const { data, error } = await supabase().auth.signUp({ email, password, options: { data: { display_name: name.trim().slice(0, 30) }, emailRedirectTo: siteAddress() } });
    if (error) throw new Error(errorText(error));
    return { needsConfirm: !data.session };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) throw new Error(errorText(error));
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    try { localStorage.setItem(RESET_KEY, String(Date.now())); } catch { /* ignore */ }
    const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: siteAddress() });
    if (error) throw new Error(errorText(error));
  }, []);

  const setNewPassword = useCallback(async (password: string) => {
    const { error } = await supabase().auth.updateUser({ password });
    if (error) throw new Error(errorText(error));
    setRecovery(false);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const { error } = await supabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: siteAddress() } });
    if (error) throw new Error(errorText(error));
  }, []);

  /** Log out: save everything, then clear this browser back to a fresh guest. */
  const signOut = useCallback(async () => {
    const saved = await sync.flush();
    if (!saved && !window.confirm('Some recent progress has not reached your account yet (no connection?). Log out anyway and lose it?')) return;
    sync.stop();
    setLocalOwner(null);
    await apiRef.current.replaceData(emptyData());
    apiRef.current.setActiveGame(null);
    await supabase().auth.signOut();
  }, []);

  const deleteAccount = useCallback(async () => {
    const { error } = await supabase().rpc('delete_my_account');
    if (error) throw new Error(errorText(error));
    // Progress on this device stays here as guest progress.
    sync.stop();
    setLocalOwner(null);
    await supabase().auth.signOut({ scope: 'local' });
  }, []);

  const rename = useCallback(async (name: string) => {
    const n = name.trim().slice(0, 30);
    if (!n || !user) return;
    const { error } = await supabase().from('profiles').update({ display_name: n }).eq('id', user.id);
    if (error) throw new Error(errorText(error));
    setDisplayName(n);
  }, [user]);

  const groups = useCallback(async () => {
    const { data, error } = await supabase().from('groups').select('id, name, invite_code, owner_id').order('created_at');
    if (error) throw new Error(errorText(error));
    return (data ?? []) as Group[];
  }, []);
  const createGroup = useCallback(async (name: string) => {
    const { data, error } = await supabase().rpc('create_group', { group_name: name });
    if (error) throw new Error(errorText(error));
    return data as Group;
  }, []);
  const joinGroup = useCallback(async (code: string) => {
    const { data, error } = await supabase().rpc('join_group', { code });
    if (error) throw new Error(errorText(error));
    return data as Group;
  }, []);
  const leaveGroup = useCallback(async (id: string) => {
    if (!user) return;
    const { error } = await supabase().from('group_members').delete().eq('group_id', id).eq('user_id', user.id);
    if (error) throw new Error(errorText(error));
  }, [user]);
  const board = useCallback(async (groupId: string, date: string) => {
    const { data, error } = await supabase().rpc('group_board', { gid: groupId, day: date });
    if (error) throw new Error(errorText(error));
    return (data ?? []) as BoardRow[];
  }, []);

  const value: OnlineApi = {
    status, user, displayName, syncStatus, syncError, syncing, submissions,
    signUp, signIn, signInWithGoogle, signOut, deleteAccount, rename, groups, createGroup, joinGroup, leaveGroup, board, dailySetReady,
    authNotice, clearAuthNotice, recovery, requestPasswordReset, setNewPassword,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
