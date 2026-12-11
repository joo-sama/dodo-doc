# Hosting Dodo Doc (free)

Dodo Doc is a website at **https://dodo-doc.netlify.app**. Netlify builds it from the
`main` branch of this repository: every push is validated, tested, built and published
in about two minutes. The optional accounts and friends leaderboard run on a free Supabase
project (`dodo-doc`). Nothing costs money, and no card is needed.

## What lives where

| Thing | Where | Who can see it |
|---|---|---|
| App code and question bank | Netlify (built from GitHub) | Anyone with the link |
| A guest's progress | That browser only | Only them |
| A logged-in player's progress | Their browser and their Supabase account rows | Only them |
| Display name, daily scores, streak | Supabase | People in the same friends group |
| Email and password | Supabase Auth | Nobody else (passwords are hashed) |

## One-time setup

1. **Link Netlify to GitHub (continuous deployment).** In Netlify open the `dodo-doc` project →
   **Project configuration → Build & deploy → Continuous deployment → Link repository** →
   GitHub → `joo-sama/dodo-doc`, branch `main`. The build settings come from `netlify.toml`.
2. **Supabase sign-in settings** (supabase.com → project `dodo-doc` → Authentication):
   - **Sign In / Providers → Email:** turn **off** "Confirm email". Supabase's built-in
     email service only delivers to the project team, so friends couldn't confirm. Turning it
     off lets anyone sign up with an email and password straight away.
   - **URL Configuration:** set **Site URL** to `https://dodo-doc.netlify.app` and add it under
     **Redirect URLs**.
   - *Optional, Google login:* create an OAuth client in Google Cloud, paste its ID and secret
     under **Providers → Google**, then set the Netlify environment variable
     `VITE_AUTH_GOOGLE=true` and redeploy to show the button.
3. **Supabase pauses free projects after 7 days with no activity at all.** Daily play keeps it
   awake. If it ever pauses, open the project in Supabase and press **Restore**. Guest play
   keeps working meanwhile.

## The server parts (already deployed)

- `supabase/migrations/*.sql`: tables, row-level security and the group/leaderboard functions.
  Apply new files in order (Supabase SQL editor, or ask Claude with the Supabase connector).
- `supabase/functions/daily`: the edge function that picks each day's shared questions and
  re-scores leaderboard posts. It reads the question files that the Netlify build publishes
  under `/daily/`. After changing `src/engine`, run `node scripts/sync-function-engine.ts` and
  redeploy it.

## Updating

Ask Claude (with this repository selected) for a change. It is made, tested and pushed to
`main`, and Netlify republishes. Visitors get the new version on their next page load. There is
no offline copy to go stale. Guest progress lives in the browser and accounts live in Supabase,
so deploys never touch either.

## The old GitHub Pages address

`https://joo-sama.github.io/dodo-doc/` still serves the app (`.github/workflows/deploy.yml`),
with a banner pointing to the Netlify address. Anyone with guest progress there can log in on the
old address (which uploads it), then log in on the new one, or move it with a backup file.
On a free GitHub plan, Pages stops if the repository is made private, so move your progress
before doing that. The Netlify site is unaffected.

## One-file copy

`npm run build:single` still creates `dist-single/index.html`, a single-file copy of the game for
playing as a guest on a laptop. It doesn't include accounts or sync.
