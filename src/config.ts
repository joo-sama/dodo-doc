/**
 * App identity. Change the name here to rename the whole app.
 * (Also update `name`/`short_name` in public/manifest.webmanifest and the
 * <title> in index.html.)
 *
 * Keep `storageKey` unchanged after you start playing: it is the browser
 * storage namespace, and changing it hides your existing progress.
 */
export const APP = {
  name: 'MedSafari',
  tagline: 'A daily medical safari',
  storageKey: 'medsafari',
  /** The first date offered in the Archive. */
  archiveStart: '2026-12-01',
  version: '1.0.0',
};
