import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Website mode: Fledge is a normal website, not an installable offline app.
 * This emits a tiny sw.js that removes the offline worker older versions
 * installed, so those visitors get fresh pages from now on.
 */
function retireServiceWorker(): Plugin {
  return {
    name: 'dodo-retire-sw',
    apply: 'build',
    generateBundle() {
      const source = `/* Fledge: retires the old offline worker. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/**
 * Publishes the daily prompts for the leaderboard's server function:
 * daily/index.json (id + category of every playable prompt) and
 * daily/q/<id>.json (one question each, fetched only for the day's seven).
 */
function dailyData(): Plugin {
  return {
    name: 'dodo-daily-data',
    apply: 'build',
    generateBundle() {
      const dir = join(__dirname, 'src/data/questions');
      const index: { id: string; category: string; n: number }[] = [];
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
        const mod = JSON.parse(readFileSync(join(dir, f), 'utf8'));
        for (const q of Array.isArray(mod) ? mod : mod.questions ?? []) {
          if (!q?.category || !q.answers?.length) continue;
          // Retired prompts stay published so days that already used them can still be scored,
          // but they leave the index, so no new day picks them.
          this.emitFile({ type: 'asset', fileName: `daily/q/${q.id}.json`, source: JSON.stringify(q) });
          if (q.reviewStatus !== 'Disabled') index.push({ id: q.id, category: q.category, n: q.answers.length });
        }
      }
      index.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      this.emitFile({ type: 'asset', fileName: 'daily/index.json', source: JSON.stringify(index) });
    },
  };
}

/** Identifies this build, so an app left open for days can tell a newer one is out. */
const BUILD_ID = String(Date.now());
function versionFile(): Plugin {
  return {
    name: 'dodo-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: mode === 'single' ? [react(), viteSingleFile()] : [react(), retireServiceWorker(), dailyData(), versionFile()],
  json: { stringify: true },
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 4000,
  },
  test: {
    environment: 'node',
  },
}));
