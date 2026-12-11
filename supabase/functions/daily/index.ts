/**
 * Fledge `daily` edge function.
 *
 *   POST { action: 'set', date }            -> { date, qids }   the official questions for a day (anyone)
 *   POST { action: 'submit', date, runs }   -> verified score    (logged-in players, once per day)
 *
 * The official set is chosen once per day and stored in `daily_sets`, so all
 * friends get the same seven questions. Scores are worked out here from the
 * typed answers and written with the service role; browsers can't write them.
 * Question data comes from the published site (daily/index.json, daily/q/<id>.json).
 * After changing src/engine, run scripts/sync-function-engine.ts and redeploy.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
// engine.js is src/engine bundled by scripts/sync-function-engine.ts.
import { officialDailySet, verifyDaily } from './engine.js';

type Question = { id: string; answers: unknown[] };
type DailyIndexEntry = { id: string; category: string };
type DailyClaim = { qid: string; answerIndex?: number | null; text?: string; chosen?: boolean };

// Where the question files are published. The old address is a fallback while the site is renamed.
const SITES = [Deno.env.get('DODO_SITE_URL'), 'https://playfledge.netlify.app', 'https://playhoot.netlify.app']
  .filter((u): u is string => !!u)
  .map((u) => u.replace(/\/$/, ''));
async function siteFetch(path: string, init?: RequestInit): Promise<Response> {
  let last: Response | null = null;
  for (const site of SITES) {
    try {
      const res = await fetch(`${site}${path}`, init);
      if (res.ok) return res;
      last = res;
    } catch { /* try the next address */ }
  }
  return last ?? new Response(null, { status: 502 });
}
const FIRST_DAY = '2026-12-01';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (key: string, n: number) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const utcToday = () => new Date().toISOString().slice(0, 10);

let indexCache: { at: number; index: DailyIndexEntry[] } | null = null;
async function dailyIndex(): Promise<DailyIndexEntry[]> {
  if (indexCache && Date.now() - indexCache.at < 10 * 60_000) return indexCache.index;
  const res = await siteFetch('/daily/index.json', { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`Could not load the question index (${res.status}).`);
  const index = (await res.json()) as DailyIndexEntry[];
  indexCache = { at: Date.now(), index };
  return index;
}

const questionCache = new Map<string, Question>();
async function question(id: string): Promise<Question> {
  const hit = questionCache.get(id);
  if (hit) return hit;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('Bad question id.');
  const res = await siteFetch(`/daily/q/${id}.json`);
  if (!res.ok) throw new Error(`Could not load question ${id} (${res.status}).`);
  const q = (await res.json()) as Question;
  questionCache.set(id, q);
  return q;
}

async function officialSet(date: string): Promise<string[]> {
  const found = await admin.from('daily_sets').select('qids').eq('date', date).maybeSingle();
  if (found.error) throw found.error;
  if (found.data) return found.data.qids as string[];
  const recentRows = await admin.from('daily_sets').select('date, qids').gte('date', addDays(date, -60)).lt('date', date).order('date', { ascending: false });
  if (recentRows.error) throw recentRows.error;
  const rows = recentRows.data ?? [];
  const yesterday = rows.find((r) => r.date === addDays(date, -1))?.qids ?? [];
  const qids = officialDailySet(date, await dailyIndex(), rows.map((r) => r.qids as string[]), yesterday);
  if (qids.length !== 7) throw new Error('Not enough daily questions to build a set.');
  const ins = await admin.from('daily_sets').insert({ date, qids }).select('qids');
  if (ins.error) {
    // Another request created it first: use theirs.
    const again = await admin.from('daily_sets').select('qids').eq('date', date).single();
    if (again.error) throw again.error;
    return again.data.qids as string[];
  }
  return ins.data[0].qids as string[];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const date = String(body.date ?? '');
    if (!DATE_RE.test(date)) return json({ error: 'Bad date.' }, 400);
    const today = utcToday();

    if (body.action === 'set') {
      if (date < FIRST_DAY || date > addDays(today, 1)) return json({ error: 'That day is not available.' }, 400);
      return json({ date, qids: await officialSet(date) });
    }

    if (body.action === 'submit') {
      // Timezones run from UTC-12 to UTC+14, so "today" is one of three UTC dates.
      if (date < addDays(today, -1) || date > addDays(today, 1)) return json({ error: "Only today's challenge can go on the leaderboard." }, 400);
      const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
      const { data: auth, error: authError } = await admin.auth.getUser(token);
      if (authError || !auth?.user) return json({ error: 'Log in to post scores.' }, 401);
      const userId = auth.user.id;

      const existing = await admin.from('daily_scores').select('score, correct, bird, rare').eq('user_id', userId).eq('date', date).maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) return json({ already: true, ...existing.data });

      const qids = await officialSet(date);
      const questions = new Map<string, Question>();
      for (const q of await Promise.all(qids.map(question))) questions.set(q.id, q);
      let result;
      try {
        result = verifyDaily(qids, questions, (body.runs ?? []) as DailyClaim[]);
      } catch (e) {
        return json({ error: (e as Error).message }, 422);
      }
      const ins = await admin.from('daily_scores').insert({
        user_id: userId, date, score: result.total, correct: result.correct, bird: result.bird, rare: result.rare, detail: result.runs,
      });
      if (ins.error) {
        if (ins.error.code === '23505') return json({ already: true });
        throw ins.error;
      }
      return json({ score: result.total, correct: result.correct, bird: result.bird, rare: result.rare, rejected: result.runs.filter((r) => r.rejected).length });
    }

    return json({ error: 'Unknown action.' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'Server error. Try again in a moment.' }, 500);
  }
});
