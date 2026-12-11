/** Post-question feedback: result, explanations, all answers by tier, notebook actions. */
import React, { useState } from 'react';
import type { Question, Tier } from '../engine/types.ts';
import { TIERS, TIER_POINTS } from '../engine/types.ts';
import type { QuestionRun } from '../engine/game.ts';
import { useApp } from './AppContext.tsx';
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
  const higher = q.answers
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => TIER_POINTS[a.tier] > myPoints)
    .sort((x, y) => TIER_POINTS[y.a.tier] - TIER_POINTS[x.a.tier])
    .slice(0, 3);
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

      {mine?.darkHorse && (
        <div className="card anim-pop" style={{ background: '#1f2433', color: '#f3ead7', borderColor: '#d9a24a' }}>
          <div className="row">
            <span className="rare-star anim-glow" aria-hidden>✦</span>
            <div>
              <div style={{ fontFamily: 'var(--serif)', fontWeight: 700, fontSize: '1.15rem', color: '#e8b968' }}>Rare answer! +100 seeds</div>
              <div className="small" style={{ color: '#e6dccb' }}>{spell(mine.darkHorseNote ?? mine.explanation ?? "")}</div>
            </div>
          </div>
        </div>
      )}

      <div className="card flat">
        <div className="q-specialty">{q.subspecialty} · {q.specialty}</div>
        <p className="q-text" style={{ fontSize: '1.08rem', marginTop: 6 }}>{spell(q.question)}</p>
        {mine?.explanation && <p className="small" style={{ margin: "8px 0 0" }}><strong>Why it counts:</strong> {spell(mine.explanation ?? "")}</p>}
        {run.attempts.length > 0 && (
          <div className="small muted" style={{ marginTop: 8 }}>
            Your attempts: {run.attempts.map((a) => a.text).filter(Boolean).join(' · ') || '–'}
          </div>
        )}
      </div>

      {higher.length > 0 && !compact && (
        <div className="card flat">
          <h3>{ok ? 'Higher-scoring answers' : 'Answers you could have given'}</h3>
          <ul className="answer-list">
            {higher.map(({ a, i }) => (
              <li key={i}>
                <div className="spread">
                  <strong>{spell(a.canonicalAnswer)}</strong>
                  <TierBadge tier={a.tier} />
                </div>
                {a.explanation && <div className="small muted">{spell(a.explanation)}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!compact && (
        <>
          <div className="card flat">
            <h3>About this question</h3>
            <p className="small" style={{ margin: 0 }}>{spell(q.explanation)}</p>
            {q.jurisdiction && <p className="small muted" style={{ margin: '6px 0 0' }}>Guideline context: {q.jurisdiction}</p>}
          </div>
          <AllAnswers q={q} run={run} dhShown={dhShown} />
          {q.incorrectAnswers.length > 0 && (
            <details className="disclose card flat">
              <summary>Common wrong answers</summary>
              <ul className="answer-list">
                {q.incorrectAnswers.map((w, i) => (
                  <li key={i}>
                    <strong>{spell(w.answer)}</strong>
                    <div className="small muted">{spell(w.explanation)}</div>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {q.references.length > 0 && (
            <div className="small faint">
              References: {q.references.map((r, i) => (
                <span key={i}>{i > 0 && '; '}{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> : r.title}</span>
              ))}
            </div>
          )}
          <div className="tiny faint">Review status: {q.reviewStatus}{q.lastReviewed ? ` (${q.lastReviewed})` : ''} · {q.id}</div>
        </>
      )}
      <QuestionActions q={q} run={run} />
    </div>
  );
}

function AllAnswers({ q, run, dhShown }: { q: Question; run: QuestionRun; dhShown: boolean }) {
  const spell = useSpell();
  const { addNote, data, removeNote } = useApp();
  const toast = useToast();
  const groups = [...TIERS].reverse().map((t) => ({ t, items: q.answers.map((a, i) => ({ a, i })).filter(({ a }) => a.tier === t) })).filter((g) => g.items.length);
  const factFor = (i: number) => data.notebook.find((n) => n.type === 'fact' && n.qid === q.id && n.answerIndex === i);
  return (
    <details className="disclose card flat" open={false}>
      <summary>All {q.answers.length} accepted answers</summary>
      {groups.map(({ t, items }) => (
        <div key={t} className="tier-group">
          <h4><TierBadge tier={t as Tier} /> <span className="muted">{TIER_POINTS[t as Tier]} seeds</span></h4>
          <ul className="answer-list">
            {items.map(({ a, i }) => {
              const saved = factFor(i);
              return (
                <li key={i} className={run.answerIndex === i && run.status === 'correct' ? 'mine' : ''}>
                  <div className="spread">
                    <strong>
                      {spell(a.canonicalAnswer)}
                      {a.darkHorse && dhShown && <span className="pill" style={{ marginLeft: 6, background: '#1f2433', color: '#e8b968' }}>Rare answer</span>}
                      {run.answerIndex === i && run.status === 'correct' && <span className="sr-only"> (your answer)</span>}
                    </strong>
                    <button
                      className="icon-btn"
                      style={{ width: 36, height: 36 }}
                      aria-label={saved ? `Remove ${a.canonicalAnswer} from notebook` : `Save ${a.canonicalAnswer} as an interesting fact`}
                      onClick={() => {
                        if (saved) removeNote(saved.id);
                        else {
                          addNote({ type: 'fact', qid: q.id, answerIndex: i });
                          toast('Saved to your notebook');
                        }
                      }}
                    >
                      <Icon name={saved ? 'bookmarkFill' : 'bookmark'} size={18} />
                    </button>
                  </div>
                  {a.aliases.length > 0 && <div className="tiny faint">Also: {a.aliases.join(', ')}</div>}
                  {a.explanation && <div className="small muted">{spell(a.explanation)}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </details>
  );
}

export function QuestionActions({ q, run }: { q: Question; run?: QuestionRun }) {
  const { data, addNote, removeNote } = useApp();
  const toast = useToast();
  const [flagOpen, setFlagOpen] = useState(false);
  const [reason, setReason] = useState('Incorrect information');
  const [note, setNote] = useState('');
  const bm = data.notebook.find((n) => n.type === 'bookmark' && n.qid === q.id);
  const flagged = data.notebook.some((n) => n.type === 'flag' && n.qid === q.id && n.status !== 'resolved');
  return (
    <div className="row wrap">
      <button className="btn sm" onClick={() => (bm ? removeNote(bm.id) : (addNote({ type: 'bookmark', qid: q.id }), toast('Bookmarked')))} aria-pressed={!!bm}>
        <Icon name={bm ? 'bookmarkFill' : 'bookmark'} size={18} /> {bm ? 'Bookmarked' : 'Bookmark'}
      </button>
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
              addNote({ type: 'flag', qid: q.id, reason, note, status: 'open', text: run?.attempts.map((a) => a.text).join(' · ') });
              setFlagOpen(false);
              setNote('');
              toast('Flag saved to your notebook');
            }}
          >
            Save flag
          </button>
        </div>
      </Modal>
    </div>
  );
}
