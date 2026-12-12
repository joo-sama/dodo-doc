/** Post-question feedback: result, explanations, all answers by tier, flagging. */
import React, { useState } from 'react';
import type { Question, Tier } from '../engine/types.ts';
import { TIERS, TIER_LABELS, TIER_POINTS } from '../engine/types.ts';
import type { QuestionRun } from '../engine/game.ts';
import { useApp } from './AppContext.tsx';
import { sendFlag } from '../online/flags.ts';
import { CarrotCount, Modal, TierBadge, useSpell, useToast } from './components.tsx';
import { Icon } from './Icons.tsx';
import { AnimalArt } from './Animals.tsx';

const STATUS_TEXT: Record<string, string> = {
  expired: "Time's up",
  skipped: 'Skipped',
  revealed: 'Answers revealed',
  pending: 'Not answered',
  active: 'Not answered',
  paused: 'Not answered',
};

export function FeedbackView({ q, run, revealDarkHorse, compact = false }: { q: Question; run: QuestionRun; revealDarkHorse: boolean; compact?: boolean }) {
  const spell = useSpell();
  const ok = run.status === 'correct';
  const mine = ok && run.answerIndex != null ? q.answers[run.answerIndex] : null;
  const myPoints = mine ? TIER_POINTS[mine.tier] : 0;
  const dhShown = revealDarkHorse || (mine?.darkHorse ?? false);

  return (
    <div className="stack">
      <div className={`result-banner ${ok ? 'ok' : 'no'}`} role="status" aria-live="polite">
        <div style={{ flex: 1 }}>
          <div className="small muted">{ok ? (run.hintUsed ? 'Accepted (hint used: practice only)' : 'Accepted') : STATUS_TEXT[run.status]}</div>
          <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{ok ? spell(mine!.canonicalAnswer) : 'No seeds this time'}</div>
          {ok && run.answerText && run.answerText.toLowerCase() !== mine!.canonicalAnswer.toLowerCase() && (
            <div className="small muted">You typed “{run.answerText}”</div>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          <CarrotCount n={run.points} size={20} />
          {mine && <div style={{ marginTop: 4 }}><TierBadge tier={mine.tier} /></div>}
        </div>
      </div>


      <div className="card flat">
        <div className="q-specialty">{q.subspecialty} – {q.specialty}</div>
        <p className="q-text" style={{ fontSize: '1.08rem', marginTop: 6 }}>{spell(q.question)}</p>
        {run.attempts.length > 0 && (
          <div className="small muted" style={{ marginTop: 8 }}>
            Your attempts: {run.attempts.map((a) => a.text).filter(Boolean).join(' – ') || '–'}
          </div>
        )}
      </div>

      {!compact && <AllAnswers q={q} run={run} dhShown={dhShown} />}
      <QuestionActions q={q} run={run} />
    </div>
  );
}

/** Every accepted answer, grouped by tier, with a search box. */
function AllAnswers({ q, run }: { q: Question; run: QuestionRun; dhShown: boolean }) {
  const spell = useSpell();
  const [find, setFind] = useState('');
  const [open, setOpen] = useState(false);
  const needle = find.trim().toLowerCase();
  const hit = (a: Question['answers'][number]) => !needle || [a.canonicalAnswer, ...a.aliases].some((t) => t.toLowerCase().includes(needle));
  const groups = [...TIERS].reverse()
    .map((t) => ({ t, items: q.answers.map((a, i) => ({ a, i })).filter(({ a }) => a.tier === t && hit(a)) }))
    .filter((g) => g.items.length);
  return (
    <div className="card flat">
      <h3 style={{ margin: 0 }}>All answers</h3>
      <input className="input answer-search" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search answers" aria-label="Search answers" />
      {!needle && (
        <button type="button" className="link-btn answers-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? 'Hide the list' : 'Show the full list'}
        </button>
      )}
      {(open || needle) && groups.length === 0 && <p className="small muted" style={{ margin: '8px 0 0' }}>No answers match “{find.trim()}”.</p>}
      {(open || needle) && groups.map(({ t, items }) => (
        <div key={t} className="sheet-tier">
          <span className={`tier-chip tf-${t}`}>{TIER_LABELS[t as Tier]} – {TIER_POINTS[t as Tier]}</span>
          <div className="sheet-answers">
            {items.map(({ a, i }) => {
              const mine = run.answerIndex === i && run.status === 'correct';
              return (
                <span key={i} className={`sheet-a ${mine ? 'mine' : ''}`} title={a.aliases.length ? `Also: ${a.aliases.join(', ')}` : undefined}>
                  {spell(a.canonicalAnswer)}{mine && <span className="sr-only"> (your answer)</span>}
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function QuestionActions({ q, run }: { q: Question; run?: QuestionRun }) {
  const { data, addNote } = useApp();
  const toast = useToast();
  const [flagOpen, setFlagOpen] = useState(false);
  const [reason, setReason] = useState('Incorrect information');
  const [note, setNote] = useState('');
  const flagged = data.notebook.some((n) => n.type === 'flag' && n.qid === q.id && n.status !== 'resolved');
  return (
    <div className="row wrap">
      <button className="btn sm" onClick={() => setFlagOpen(true)}>
        <Icon name="flag" size={18} /> {flagged ? 'Flagged' : 'Flag an issue'}
      </button>
      <Modal open={flagOpen} onClose={() => setFlagOpen(false)} title="Flag this question">
        <div className="stack">
          <label className="field">
            <span>What's wrong?</span>
            <select className="select input" value={reason} onChange={(e) => setReason(e.target.value)}>
              {['Incorrect information', 'Missing valid answer', 'Wrong rarity tier', 'Unclear question', 'Typo or wording', 'Other'].map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Details (optional)</span>
            <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Answer X should also be accepted" />
          </label>
          <button
            className="btn primary block"
            onClick={() => {
              const attempt = run?.attempts.map((a) => a.text).join(' – ');
              addNote({ type: 'flag', qid: q.id, reason, note, status: 'open', text: attempt });
              void sendFlag({ qid: q.id, reason, note, attempt }).then((ok) => toast(ok ? 'Thanks! Your flag has been sent.' : 'Couldn’t send your flag. Check your connection and try again.'));
              setFlagOpen(false);
              setNote('');
            }}
          >
            Send flag
          </button>
        </div>
      </Modal>
    </div>
  );
}
