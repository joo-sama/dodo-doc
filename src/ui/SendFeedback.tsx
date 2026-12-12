/** "Send feedback" link and its form. */
import React, { useState } from 'react';
import { Modal, useToast } from './components.tsx';
import { sendFeedback, type FeedbackKind } from '../online/feedback.ts';

const KINDS: [FeedbackKind, string][] = [['idea', 'Idea'], ['problem', 'Problem'], ['other', 'Other']];

export function SendFeedback({ className = 'link-btn', label = 'Send feedback' }: { className?: string; label?: React.ReactNode }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>('idea');
  const [message, setMessage] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    const ok = await sendFeedback(kind, message, replyTo);
    setBusy(false);
    if (ok) {
      setOpen(false);
      setMessage('');
      setReplyTo('');
      toast('Thanks! We read every message.');
    } else toast('Couldn’t send. Check your connection and try again.');
  };

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Send feedback">
        <form className="stack" onSubmit={submit}>
          <div className="seg" role="radiogroup" aria-label="Type of feedback">
            {KINDS.map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>
            ))}
          </div>
          <label className="field"><span>Your message</span>
            <textarea className="input" rows={5} maxLength={2000} required value={message} onChange={(e) => setMessage(e.target.value)}
              placeholder={kind === 'problem' ? 'What happened, and on which screen?' : kind === 'idea' ? 'What would make Fledged better?' : 'Anything on your mind'} />
          </label>
          <label className="field"><span>Email for a reply (optional)</span>
            <input className="input" type="email" maxLength={200} autoComplete="email" inputMode="email" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} />
          </label>
          <p className="small muted" style={{ margin: 0 }}>
            Please don’t include any sensitive information. Only the Fledged team reads feedback, and your email is used only to reply to you.
          </p>
          <button className="btn primary block" disabled={busy || !message.trim()}>{busy ? 'Sending…' : 'Send'}</button>
        </form>
      </Modal>
    </>
  );
}
