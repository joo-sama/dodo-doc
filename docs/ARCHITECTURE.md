# Architecture

Dodo Doc is a React + TypeScript website built with Vite and hosted on Netlify. Questions ship as
JSON inside the build, and player data is kept in the browser (IndexedDB, with a localStorage
fallback). A small free Supabase project adds the optional online layer: login, synced progress
and the friends leaderboard. Guests never need it.

```
src/
  config.ts             App name / storage namespace (rename the app here)
  engine/               Pure, framework-free logic (unit-tested)
    types.ts            Question schema, tiers, specialties
    normalize.ts        Layer 1: answer normalisation (spelling, plurals, possessives, order)
    distance.ts         Damerau-Levenshtein (OSA) distance
    match.ts            Layers 2-6: exact, alias, variants, guarded fuzzy, clarification, unrecognised
    game.ts             Deadline-based game state machine (start/submit/skip/expire/pause/next)
    scoring.ts          Tier points, 700-scale normalisation, bird thresholds
    selection.ts        Daily (deterministic, seeded), mixed, specialty, survival selection
    srs.ts              Leitner-box spaced repetition + revision priority
    stats.ts            Streaks, general/specialty stats, knowledge profile
    achievements.ts     Achievements derived from game history
    validate.ts         Schema validation (used by build script and in-app import)
    importer.ts         Import analysis (new / update / duplicate / invalid)
    verify.ts           Server-side checks: official daily set + re-scoring typed answers
    dates.ts, random.ts Timezone-aware date keys; seeded PRNG
  storage/
    db.ts               IndexedDB wrapper (kv blobs + games store)
    model.ts            User data model, settings, migrations, backups
  data/
    questions/*.json    The question bank (every file is auto-loaded)
    minigames/*.json    Mini-game content
    bank.ts             Loads + validates built-in questions, merges your edits/imports
  online/               Optional online layer (Supabase)
    client.ts           Supabase client (public URL + publishable key from config.ts)
    sync.ts             Uploads changes to the account a moment after they happen
    merge.ts            Combines guest progress with an account on first login (unit-tested)
    OnlineContext.tsx   Login state, sync on login/focus, shared daily set, score posting, groups
  ui/                   React screens and components (pages/Account.tsx: account, friends, join)
scripts/                validate-questions.ts, list-questions.mjs, sync-function-engine.ts
tests/                  Vitest unit tests (engine, matcher, storage, merge, verify, whole-bank integrity)
public/                 Icons
supabase/
  migrations/           Database schema, row-level security and group/leaderboard functions
  functions/daily/      Edge function: official daily set + server-scored leaderboard posts
    engine.js           src/engine bundled by scripts/sync-function-engine.ts (do not edit)
netlify.toml            Build command (validate, test, build) and cache headers
```

## Key decisions

- **Timers use deadlines.** Each question stores `deadline = start + 30s`. Every tick, submission,
  refresh and resume compares `Date.now()` with the deadline, so backgrounding the tab, refreshing
  or closing the app can't add time. An answer submitted after the deadline is rejected and the
  question is recorded as expired. The in-progress game is mirrored to localStorage synchronously
  on every change, so a refresh resumes exactly where you were.
- **The engine is pure.** Every transition takes `(state, ..., now)` and returns new state. That
  makes duplicate submissions impossible (a closed question returns `closed`) and keeps the logic
  testable.
- **Daily sets are deterministic.** They are seeded by the date, picked from the bank sorted by id,
  and **saved on first generation**, so later imports never change a past day. Questions used in
  the last 60 days are avoided where possible.
- **Achievements and stats are derived.** They are computed from the stored game records, never
  stored separately, so they can't drift out of sync.
- **Matching is guarded.** Fuzzy matching is off for terms of 5 characters or fewer and for
  abbreviations. It requires numbers to match exactly, rejects meaning-flipping pairs
  (hyper/hypo, mellitus/insipidus, ileum/ilium, inter/intra, …), and won't fire when the input is
  itself a different known term anywhere in the bank (so "hypothyroidism" never matches
  "hyperthyroidism"). Ambiguous or partial input gets a clarification prompt instead of a guess.
- **Hash routing** (`#/stats`) works on any static host and sub-folder.
- **Website, not an installable app.** There is no offline cache. The build emits a tiny
  `sw.js` whose only job is to remove the offline worker older versions installed, and
  `main.tsx` unregisters it too, so every visit gets the latest version.

## Online layer (optional)

- **Guests** play exactly as before; everything stays in this browser.
- **Accounts** (Supabase Auth, email + password; Google can be switched on) sync progress:
  each completed game is a row in `user_games`, and the notebook, spaced repetition, daily
  sets, aviary/meta and settings are rows in `user_kv`. The first login on a device merges guest
  progress into the account (`online/merge.ts`, nothing dropped). After that, each tab pulls on
  focus and takes any key another device changed since it last looked. Logging out uploads
  everything, then resets this browser to a fresh guest.
- **Everyone gets the same daily questions.** The first request for a date makes the `daily`
  edge function pick the set (same algorithm as the app, avoiding the previous 60 official
  sets) and store it in `daily_sets`. The app adopts it unless that day is already under way.
- **Leaderboard scores can't be made up.** After an official daily, the browser sends only the
  words typed and which answer each was credited to. The edge function re-runs the matcher
  on the server against the published question files (`/daily/q/<id>.json`, emitted by
  `vite.config.ts`) and writes `daily_scores` with the service role. Browsers can't write that
  table, and only the first official attempt per day counts. What can't be stopped is someone
  looking answers up while they play.
- **Privacy** is enforced by row-level security: you read and write only your own progress;
  group-mates see only each other's display name and daily scores, never emails. Invite codes
  join groups through `join_group`, and `group_board` returns a group's day with 7-day totals and
  verified streaks. "Delete my account" removes the auth user and everything cascades.
- **Changing the matcher or scoring** (`src/engine`): run `node scripts/sync-function-engine.ts`
  and redeploy the `daily` function. `tests/verify.test.ts` fails until the bundle is current.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (once) |
| `npm run dev` | Local development server |
| `npm test` | Unit tests |
| `npm run validate` | Validate every question bank file |
| `npm run build` | Production build into `dist/` (plus `daily/` question files for the server) |
| `node scripts/sync-function-engine.ts` | Rebuild the edge function's engine bundle |
| `npm run build:single` | Single-file build into `dist-single/index.html` |
| `node scripts/list-questions.mjs [filter]` | List existing questions (to avoid duplicates) |
