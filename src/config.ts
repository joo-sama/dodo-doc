/**
 * App identity. Change the name here to rename the whole app.
 * (Also update `name`/`short_name` in public/manifest.webmanifest and the
 * <title> in index.html.)
 *
 * Keep `storageKey` unchanged after you start playing: it is the browser
 * storage namespace, and changing it hides your existing progress.
 */
export const APP = {
  name: 'Dodo Doc',
  tagline: 'Daily medical trivia',
  storageKey: 'medsafari',
  /** The first date offered in the Archive. */
  archiveStart: '2026-12-01',
  version: '1.0.0',
  author: 'Khadija Suleiman',
  /** The author's LinkedIn profile. Leave empty to show the name without a link. */
  authorUrl: 'https://www.linkedin.com/in/khadija-suleiman-514929208',
};

/**
 * Online features (optional login, sync and friends leaderboard) use a free
 * Supabase project. These values are public by design: the database's
 * row-level security rules decide what each player may read or write.
 * Override them with VITE_SUPABASE_URL / VITE_SUPABASE_KEY when building.
 */
export const ONLINE = {
  supabaseUrl: (import.meta.env?.VITE_SUPABASE_URL as string | undefined) ?? 'https://zxmibsthqqhuzgplinco.supabase.co',
  supabaseKey: (import.meta.env?.VITE_SUPABASE_KEY as string | undefined) ?? 'sb_publishable_NBr4-CGsXm__xW1LSgfLpA_1H9gqhmx',
  /** Show "Continue with Google" (turn on after enabling Google in Supabase Auth). */
  google: (import.meta.env?.VITE_AUTH_GOOGLE as string | undefined) === 'true',
};
