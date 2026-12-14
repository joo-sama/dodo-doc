/**
 * Phones keep a web app open for days without reloading it. This notices when a newer
 * version has been published and reloads, unless a question is on screen.
 */
import { loadActiveGame } from './storage/model.ts';

declare const __BUILD_ID__: string | undefined;
const BUILD = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : null;

let pending: Promise<boolean> | null = null;

/** Reloads into the newer version if there is one and it's safe; resolves false otherwise. */
export function updateIfNewer(): Promise<boolean> {
  if (!BUILD) return Promise.resolve(false);
  pending ??= (async () => {
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      const id = res.ok ? ((await res.json()) as { id?: string }).id : null;
      if (!id || id === BUILD) return false;
      const g = loadActiveGame();
      if (g && g.phase !== 'intro' && g.phase !== 'done') return false; // never interrupt a question
      location.reload();
      return true;
    } catch {
      return false;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

export function watchForUpdates() {
  if (!BUILD) return;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void updateIfNewer();
  });
  window.setInterval(() => void updateIfNewer(), 10 * 60_000);
}
