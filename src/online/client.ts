/** The shared Supabase client (login session kept in this browser). */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ONLINE } from '../config.ts';

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(ONLINE.supabaseUrl, ONLINE.supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // PKCE returns ?code=… rather than #tokens, which keeps the #/ router intact.
        flowType: 'pkce',
        // OnlineContext swaps the ?code= itself so it can report a link that can't log in.
        detectSessionInUrl: false,
        storageKey: 'medsafari:auth',
      },
    });
  }
  return client;
}

/** Address to send people back to after Google or an email link. */
export function siteAddress(): string {
  return `${location.origin}${location.pathname}`;
}

/** Turn Supabase/Postgres errors into a short sentence. */
export function errorText(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No connection. Check your internet and try again.';
  if (/Invalid login credentials/i.test(m)) return 'Wrong email or password.';
  if (/User already registered/i.test(m)) return 'That email already has an account. Log in instead.';
  if (/Password should be/i.test(m)) return 'Choose a password of at least 6 characters.';
  if (/Email not confirmed/i.test(m)) return 'Confirm your email first (check your inbox), then log in.';
  if (/rate limit/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
  return m.replace(/^.*?exception:\s*/i, '');
}
