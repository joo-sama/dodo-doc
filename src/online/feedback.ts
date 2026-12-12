/** General feedback goes to the project's database; only the owner can read it. */
import { supabase } from './client.ts';

export type FeedbackKind = 'idea' | 'problem' | 'other';

export async function sendFeedback(kind: FeedbackKind, message: string, replyTo: string): Promise<boolean> {
  try {
    const { error } = await supabase().from('feedback').insert({
      kind,
      message: message.trim().slice(0, 2000),
      reply_to: replyTo.trim().slice(0, 200) || null,
      page: location.hash.replace(/^#/, '').split('?')[0].slice(0, 60) || '/',
    });
    return !error;
  } catch {
    return false;
  }
}
