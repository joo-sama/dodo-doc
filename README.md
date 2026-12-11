# Dodo Doc

A personal daily medical trivia game. Each day announces four categories and asks seven broad
prompts ("Name something a doctor wears at work"), 30 seconds each. Any correct answer counts, but
common answers earn a few seeds and rare ones earn lots. Your score raises a bird for your
Aviary: Chicken (30+), Kiwi (80+), Ostrich (160+), Peacock (250+), Dodo (340+) or Cassowary (500+). Below 30
seeds there is no bird. Very rare answers are marked ✦ and score the full 100 seeds; a rare answer in the daily, on the day,
also brings a Moa to your aviary.

It's a free website with no ads. Play as a **guest** and everything is saved in your own browser,
or **log in** (optional, free) to keep your streak, birds and progress safe across devices and
join a **friends leaderboard** for the daily challenge.

> This application is intended for medical trivia and educational revision. It is not a substitute
> for verified medical literature, professional clinical judgment or clinical guidelines.

## What's inside

- **One landing page:** everything is on a single scrolling page (aviary, today's challenge,
  friends board, more games, past days, recent birds, account). Tapping something opens it,
  and every page has a Back button. Light or dark follows the phone.
- **Game modes:**
  - Daily Challenge: four announced categories, one official attempt, streaks. Always 30 seconds.
  - Past days: the last 30 days, free to play, with each day's categories shown (and tomorrow's,
    locked). Only a day's challenge played on that day adds a bird to the aviary.
  - Zen: untimed, with hints and reveal.
  - Survival: three lives, rising difficulty.
- **Home aviary:** a pixel-art yard with every daily bird you've earned, 8 to a field. When a
  field fills up a new one opens: swipe across to see it. Tap the grass to scatter seeds and feed
  them; the pond ripples. On some days a bird falls sick: **Call the vet** for a case vignette
  told about your bird ("Your kiwi (picture a 19-year-old student) has…") with four options; the
  right answer cures it (154 usable cases in `src/data/vet/`).
- **Zen** is for learning: no timer, hints allowed, and no seeds or birds.
- **Daily themes:** each day draws four categories (shown in advance) from 360 broad
  "Name a…" prompts with 100–500 accepted answers each, from obvious to rare.
- **Mini-games:** Missing Word, Ballpark, Clinical Triads, Connections and Clinical Detective.
  Three rounds each, the same puzzles for everyone, once a day per game (up to 15 seeds each).
- **Answer recognition:** handles abbreviations, synonyms, British and American spelling,
  possessives, plurals, word order and typos. It guards against look-alike terms
  (hyper/hypo, mellitus/insipidus…), asks "Did you mean…?" when your answer is ambiguous, and
  says "not recognised" (rather than "wrong") for answers missing from the bank.
- **Friends:** create a group, share its invite code or link, and compare each day's score,
  bird, 7-day total and streak. Leaderboard scores are re-checked on the server from the
  answers typed, so they can't be made up.
- **The Aviary,** with collection milestones and achievements.
- **Flags:** "Flag an issue" on any question sends it to the project's database
  (`question_flags` table in Supabase, readable only from the dashboard).
- **Settings:** sound on/off, backup and restore, reset.

## Quick start (on a computer)

```
npm install
npm run dev        # open the printed http://localhost address
npm test           # run the automated tests
npm run build      # production build in dist/
```

It's hosted on Netlify and rebuilds itself on every push to `main`; accounts and the leaderboard
use a free Supabase project. See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Adding questions

There are two ways, and neither needs code changes:

1. **In the app:** Settings → Import questions → upload or paste JSON. You see a report of what
   would be added, skipped or updated before anything is saved.
2. **In the project:** drop a new `.json` file into `src/data/questions/`, run `npm run validate`,
   then rebuild.

The format and quality rules are in **[docs/QUESTION_AUTHORING.md](docs/QUESTION_AUTHORING.md)**.
You can paste that file into any AI chat and ask for "25 questions on renal physiology in this
format". Run `node scripts/list-questions.mjs` first to see what already exists. Imported questions
stay *Unreviewed* until you check them.

## Renaming the app

Change `name` in `src/config.ts` and the `<title>` in `index.html`. Leave `storageKey` alone, or your
saved progress will seem to disappear.

## How it's built

See **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**. In short, it's React + TypeScript + Vite,
with a pure, deadline-based game engine that stores data in IndexedDB. An optional Supabase
layer adds login, sync and the server-checked friends leaderboard.

## About the content

The question bank is original and was written for this app with AI assistance. **No question has
been medically reviewed yet.** Every question is marked `Unreviewed`. Use **Flag an issue** while
playing, and change a question's status to *Reviewed* in the question manager once you've checked
it against a trusted source. References name well-known textbooks and guidelines. They are not
page-level citations, and some guideline titles should be double-checked.
