/** Question flags go to the project's database so they can be fixed for everyone. */
import { supabase } from './client.ts';

export interface Flag {
  qid: string;
  reason: string;
  note?: string;
  attempt?: string;
}

export async function sendFlag(f: Flag): Promise<boolean> {
  try {
    const { error } = await supabase().from('question_flags').insert({
      qid: f.qid.slice(0, 40),
      reason: f.reason.slice(0, 60),
      note: f.note?.trim().slice(0, 1000) || null,
      attempt: f.attempt?.trim().slice(0, 300) || null,
    });
    return !error;
  } catch {
    return false;
  }
}
