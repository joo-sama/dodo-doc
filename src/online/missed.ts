/**
 * Anonymous log of answers that weren't on the sheet, so missing answers can be
 * added. Sends only the question id and the (lower-cased) words typed: no
 * account, name or device details. Each answer is sent once per browser.
 */
import { supabase } from './client.ts';

const sent = new Set<string>();

export function reportMissed(qid: string, typed: string): void {
  const answer = typed.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
  if (answer.length < 2) return;
  const key = `${qid}|${answer}`;
  if (sent.has(key)) return;
  sent.add(key);
  try {
    void supabase().from('missed_answers').insert({ qid: qid.slice(0, 40), answer }).then(() => undefined, () => undefined);
  } catch { /* offline or not configured */ }
}
