# MedSafari

A personal daily medical trivia game. You get seven open-answer questions with 30 seconds each,
and rarer correct answers earn more carrots. At the end of a game you earn an animal for your
Stable: Mule, Donkey, Horse, Okapi, Zebra, or the secret Dark Horse.

It's free and has no ads, accounts, server or paid APIs. It works offline and can be installed on
an iPhone home screen. Everything you do is saved in your own browser.

> This application is intended for medical trivia and educational revision. It is not a substitute
> for verified medical literature, professional clinical judgment or clinical guidelines.

## What's inside

- **Game modes:**
  - Daily Challenge: deterministic, one official attempt, streaks.
  - Unlimited Play.
  - Specialty Challenge: 5–30 questions, choice of difficulty and timer.
  - Revision: spaced repetition.
  - Zen: untimed, with hints and reveal.
  - Survival: three lives, rising difficulty.
  - Archive: every past daily, free.
- **Mini-games:** Stitch, Odds, Clinical Triads, Connections and Clinical Detective.
- **Answer recognition:** handles abbreviations, synonyms, British and American spelling,
  possessives, plurals, word order and typos. It guards against look-alike terms
  (hyper/hypo, mellitus/insipidus…), asks "Did you mean…?" when your answer is ambiguous, and
  says "not recognised" (rather than "wrong") for answers missing from the bank.
- **Learning tools:**
  - The Stable, with collection milestones and achievements.
  - A statistics dashboard by specialty, with a knowledge profile.
  - My Notebook: bookmarks, missed questions, facts, Dark Horses, notes, flags and a review queue.
    It exports to Markdown or CSV.
- **Question bank tools:** a manager to search, edit, disable and review questions. Imports are
  checked before they're saved. You can export questions and back up or restore your data.

## Quick start (on a computer)

```
npm install
npm run dev        # open the printed http://localhost address
npm test           # run the automated tests
npm run build      # production build in dist/
```

To get it onto your phone, see **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for free hosting and
home-screen install.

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

Change `name` in `src/config.ts`, `name` and `short_name` in `public/manifest.webmanifest`, and the
`<title>` and `apple-mobile-web-app-title` in `index.html`. Leave `storageKey` alone, or your
saved progress will seem to disappear.

## How it's built

See **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**. In short, it's React + TypeScript + Vite,
entirely client-side. A pure, deadline-based game engine stores data in IndexedDB, and a
generated service worker provides offline use.

## About the content

The question bank is original and was written for this app with AI assistance. **No question has
been medically reviewed yet.** Every question is marked `Unreviewed`. Use **Flag an issue** while
playing, and change a question's status to *Reviewed* in the question manager once you've checked
it against a trusted source. References name well-known textbooks and guidelines. They are not
page-level citations, and some guideline titles should be double-checked.
