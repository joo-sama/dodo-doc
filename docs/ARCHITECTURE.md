# Architecture

MedSafari is a client-only React + TypeScript app built with Vite. There is no backend: questions
ship as JSON inside the build, and all player data stays in the browser (IndexedDB, with a
localStorage fallback).

```
src/
  config.ts             App name / storage namespace (rename the app here)
  engine/               Pure, framework-free logic (unit-tested)
    types.ts            Question schema, tiers, specialties
    normalize.ts        Layer 1: answer normalisation (spelling, plurals, possessives, order)
    distance.ts         Damerau-Levenshtein (OSA) distance
    match.ts            Layers 2-6: exact, alias, variants, guarded fuzzy, clarification, unrecognised
    game.ts             Deadline-based game state machine (start/submit/skip/expire/pause/next)
    scoring.ts          Tier points, 700-scale normalisation, animal thresholds
    selection.ts        Daily (deterministic, seeded), mixed, specialty, survival selection
    srs.ts              Leitner-box spaced repetition + revision priority
    stats.ts            Streaks, general/specialty stats, knowledge profile
    achievements.ts     Achievements derived from game history
    validate.ts         Schema validation (used by build script and in-app import)
    importer.ts         Import analysis (new / update / duplicate / invalid)
    dates.ts, random.ts Timezone-aware date keys; seeded PRNG
  storage/
    db.ts               IndexedDB wrapper (kv blobs + games store)
    model.ts            User data model, settings, migrations, backups
  data/
    questions/*.json    The question bank (every file is auto-loaded)
    minigames/*.json    Mini-game content
    bank.ts             Loads + validates built-in questions, merges your edits/imports
  ui/                   React screens and components
scripts/                validate-questions.ts, list-questions.mjs
tests/                  Vitest unit tests (engine, matcher, storage, whole-bank integrity)
public/                 Manifest and icons; dist/sw.js is generated at build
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
- **Hash routing** (`#/stats`) works on any static host and sub-folder, and offline.
- **The service worker** is generated at build time (see `vite.config.ts`). It precaches every
  asset, serves pages network-first with an offline fallback, and invalidates old caches by
  version.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (once) |
| `npm run dev` | Local development server |
| `npm test` | Unit tests |
| `npm run validate` | Validate every question bank file |
| `npm run build` | Production build into `dist/` (with service worker) |
| `npm run build:single` | Single-file build into `dist-single/index.html` |
| `node scripts/list-questions.mjs [filter]` | List existing questions (to avoid duplicates) |
