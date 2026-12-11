# Putting MedSafari on your phone (free)

MedSafari is a static website: a few files with no server, database, accounts or API keys.
Any free static host will do. Your progress is **never** uploaded. It lives in your phone's
browser storage for that web address.

## What's public and what's private

| Thing | Where it lives | Who can see it |
|---|---|---|
| App code and question bank | The host you choose | Anyone who has the link (and anyone who reads the repository, if it's public) |
| Your games, streaks, notebook, notes, edited/imported questions | Your browser on your device only | Only you |

Your progress belongs to **one browser on one web address**. Safari and an installed home-screen
app share it on iOS 17+ only in some cases, so pick one and stick to it. If you change the address
(a new host) or device, use **Settings → Export backup**, then **Import backup** on the new one.

> iOS can delete website data that hasn't been used for a few weeks. Installing to the home
> screen and opening it regularly helps, and so does a backup now and then.

## Option A: Netlify Drop (easiest, no Git, code not published)

1. On a computer, install Node.js 20 or newer (free from nodejs.org).
2. In the project folder run:
   ```
   npm install
   npm run build
   ```
   This creates a `dist` folder.
3. Go to **app.netlify.com/drop**, create a free account, and drag the `dist` folder onto the page.
4. You get a permanent address like `https://something-random.netlify.app`. You can rename it
   in Site settings.
5. To update later: run `npm run build` again and drag the new `dist` folder onto your site's
   **Deploys** tab.

Only the built files are uploaded, not your source folder. Anyone with the link can open the app,
but the address is hard to guess, and none of your personal data is on the server anyway.

Cloudflare Pages (pages.cloudflare.com → *Upload assets*) works the same way and is also free.

## Option B: GitHub Pages (automatic updates from Git)

1. Create a GitHub repository and push this project to the `main` branch.
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The included workflow (`.github/workflows/deploy.yml`) validates the question bank, runs the
   tests, builds, and publishes on every push.
4. Your app appears at `https://<username>.github.io/<repository>/`.

On a free GitHub account, Pages needs a **public** repository, so the source code and question bank
are visible to anyone. Your personal progress is still never uploaded. If you'd rather keep the
code private, use Option A.

## Add it to your iPhone home screen

1. Open your app's address in **Safari**.
2. Tap **Share** (the square with an up arrow), then **Add to Home Screen**, then **Add**.
3. Open MedSafari from the new icon. It runs full-screen like an app.
4. Open it once while online so it caches itself. After that it works offline.

## Option C: one-file offline copy (backup or desktop use)

`npm run build:single` creates `dist-single/index.html`, the whole app in one file. You can keep it
in cloud storage or open it on a laptop by double-clicking. Offline caching and home-screen install
need a real web address, so on the iPhone use Option A or B. Progress saved in the one-file copy is
separate from the hosted version (use backup and restore to move it).

## Updating safely

Updates never touch your saved progress. Data lives in the browser, not in the app files. Data
format changes run through versioned migrations (`src/storage/model.ts`). The app picks up a new
version the next time it's opened online (sometimes a second relaunch is needed). Before big
changes, export a backup anyway.
