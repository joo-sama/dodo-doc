/** The game screen: intro, active question, feedback, and hand-off to results. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import {
  appendQuestion, checkExpiry, chooseClarification, finishGame, goToQuestion, nextQuestion, pauseQuestion,
  remainingMs, resumeQuestion, revealAnswers, skipQuestion, startQuestion, submitAnswer, useHint,
  type GameState, MODE_LABELS,
} from '../../engine/game.ts';
import type { MatchResult } from '../../engine/match.ts';
import { MAX_INPUT_LENGTH } from '../../engine/match.ts';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { CarrotCount, useConfirm, useSpell, useToast } from '../components.tsx';
import { FeedbackView } from '../Feedback.tsx';
import { play, unlockAudio } from '../sound.ts';
import { HatchedCard, ScoreTrack, TierSquares, hatchedOn, tierLine } from '../GameBits.tsx';
import { Seed } from '../Animals.tsx';
import { categoriesOf } from '../../engine/selection.ts';
import { normalize as normalizeLoose } from '../../engine/normalize.ts';
import { nextSurvivalId } from '../launch.ts';
import { reportMissed } from '../../online/missed.ts';
import type { Question } from '../../engine/types.ts';

let gameScreens = 0;

export function GamePage() {
  const api = useApp();
  const { activeGame: game, setActiveGame, qmap, recordGame, settings } = api;
  const [now, setNow] = useState(Date.now());
  const recording = useRef(false);

  // Leaving the game screen (back button, another page) ends the game: it can't be resumed.
  const forfeitRef = useRef(api.forfeitGame);
  forfeitRef.current = api.forfeitGame;
  // No game here (it ended when the page was reloaded or left): go home. Not while saving a
  // finished game, which goes on to its results.
  useEffect(() => {
    if (!game && !recording.current) navigate('/', true);
  }, [game]);

  useEffect(() => {
    gameScreens++;
    return () => {
      gameScreens--;
      // Wait a tick: a quick remount (React dev checks) is not leaving.
      setTimeout(() => { if (gameScreens === 0) void forfeitRef.current(); }, 0);
    };
  }, []);

  // Clock: recompute from deadlines; expire overdue questions (also on resume/refresh).
  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const g = api.activeGame;
      if (g && g.phase === 'question') {
        const after = checkExpiry(g, t);
        if (after !== g) {
          setActiveGame(after);
          play('incorrect', settings);
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [api.activeGame, setActiveGame, settings]);

  // When the game finishes, save it and go to the results.
  useEffect(() => {
    if (game?.phase === 'done' && !recording.current) {
      recording.current = true;
      const done = (id: string) => {
        setActiveGame(null);
        navigate(`/results/${id}?new=1`, true);
      };
      recordGame(game).then((rec) => done(rec.id), () => done(game.id));
    }
  }, [game, recordGame, setActiveGame]);

  if (!game) {
    return (
      <div className="card center mt-lg">
        <p>No game in progress.</p>
        <button className="btn primary" onClick={() => navigate('/')}>Home</button>
      </div>
    );
  }
  if (game.phase === 'done') return <p className="center muted mt-lg">Saving…</p>;

  const run = game.runs[game.index];
  const q = run ? qmap.get(run.qid) : undefined;
  if (!q) {
    return (
      <div className="card mt-lg">
        <p>This question is no longer in the bank (it may have been removed).</p>
        <button className="btn" onClick={() => setActiveGame(finishGame(game, Date.now()))}>End game</button>
      </div>
    );
  }

  return (
    <div>
      <GameTop game={game} />
      {game.phase === 'intro' && <Intro game={game} />}
      {game.phase === 'question' && <QuestionView key={`${game.id}-${game.index}`} game={game} q={q} now={now} />}
      {game.phase === 'feedback' && <FeedbackStep game={game} q={q} />}
    </div>
  );
}

function GameTop({ game }: { game: GameState }) {
  const { setActiveGame, qmap } = useApp();
  const confirm = useConfirm();
  const latestGame = useRef(game);
  latestGame.current = game;
  const total = game.runs.reduce((n, r) => n + (r.hintUsed || r.revealed ? 0 : r.points), 0);
  const label = game.config.label ?? MODE_LABELS[game.config.mode];
  const isSurvival = game.config.mode === 'survival';
  const showTrack = !isSurvival && game.config.mode !== 'zen';
  return (
    <div className="game-head">
      <div className="game-top">
        <button
          className="icon-btn"
          aria-label="Leave game"
          onClick={async () => {
            const started = game.phase !== 'intro';
            if (!started) return navigate('/');
            // Stop the clock while they decide.
            const wasRunning = game.phase === 'question' && game.runs[game.index]?.status === 'active';
            if (wasRunning) setActiveGame(pauseQuestion(game, Date.now(), true));
            const ok = await confirm({
              title: 'Leave this game?',
              body: 'If you leave, you lose this game.',
              confirm: 'Leave',
            });
            if (ok) return navigate('/');
            if (wasRunning) {
              const cur = latestGame.current;
              if (cur) setActiveGame(resumeQuestion(cur, Date.now()));
            }
          }}
        >
          <Icon name="close" />
        </button>
        <div className="game-label">{label}</div>
        {isSurvival ? (
          <span className="small" aria-label={`${game.livesLeft} lives left`}>
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ color: i < (game.livesLeft ?? 0) ? 'var(--danger)' : 'var(--line)', marginRight: 2 }} aria-hidden>♥</span>
            ))}
          </span>
        ) : null}
        {!showTrack && (game.config.mode === 'zen' ? <span className="pill">{game.runs.filter((r) => r.status === 'correct').length} correct</span> : <CarrotCount n={total} size={18} />)}
        {game.config.mode === 'zen' && (
          <button className="btn sm" onClick={() => setActiveGame(finishGame(game, Date.now()))}>Finish</button>
        )}
      </div>
      {showTrack && <ScoreTrack game={game} qmap={qmap} />}
      {game.phase !== 'intro' && <TierSquares game={game} qmap={qmap} current={game.phase === 'question' ? game.index : undefined} />}
    </div>
  );
}

function Intro({ game }: { game: GameState }) {
  const { setActiveGame, qmap } = useApp();
  const themes = categoriesOf(game.runs.map((r) => r.qid), qmap).slice(0, 5);
  const n = game.runs.length;
  const t = game.config.timeLimit;
  return (
    <div className="card center anim-fade" style={{ padding: '28px 18px' }}>
      <h2>{game.config.label ?? MODE_LABELS[game.config.mode]}</h2>
      {themes.length > 0 && (
        <div className="theme-chips" aria-label="Today's categories">
          {themes.map((c) => <span key={c} className="theme-chip">{c}</span>)}
        </div>
      )}
      <p className="muted">
        {game.config.mode === 'survival' ? 'Three lives. Answer until they run out.' : `${n} cue${n === 1 ? '' : 's'}`}
        {t ? ` · ${t} seconds each` : ' · untimed'}
      </p>
      <p className="small muted" style={{ maxWidth: 420, margin: '0 auto 18px' }}>
        One answer per cue. The rarer your answer, the more seeds it earns. Wrong guesses are free until the time runs out.
        {game.config.official && ' This is your official attempt for today.'}
        {!game.config.official && (game.config.mode === 'daily' || game.config.mode === 'archive') && ' Just for fun: this doesn’t earn a bird or count towards your streak.'}
      </p>
      <button
        className="btn primary block"
        autoFocus
        onClick={() => {
          unlockAudio();
          setActiveGame(startQuestion(game, Date.now()));
        }}
      >
        Start question 1
      </button>
    </div>
  );
}

type LastResult = { result: MatchResult; text: string } | null;

function QuestionView({ game, q, now }: { game: GameState; q: Question; now: number }) {
  const api = useApp();
  const { setActiveGame, lexicon, settings } = api;
  const spell = useSpell();
  const toast = useToast();
  const run = game.runs[game.index];
  const [text, setText] = useState('');
  const [last, setLast] = useState<LastResult>(null);
  const [hint, setHint] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const warned = useRef(false);
  const remaining = remainingMs(run, now);
  const limit = (game.config.timeLimit ?? 0) * 1000;
  const secs = remaining == null ? null : Math.ceil(remaining / 1000);
  const frac = remaining == null || !limit ? 1 : remaining / limit;
  const level = secs != null && secs <= 5 ? 'crit' : secs != null && secs <= 10 ? 'low' : '';
  const paused = run.status === 'paused';
  const closed = run.status !== 'active';
  const isZen = game.config.mode === 'zen';

  useEffect(() => {
    if (secs != null && secs <= 5 && secs > 0 && !warned.current && run.status === 'active') {
      warned.current = true;
      play('countdown', settings);
    }
  }, [secs, run.status, settings]);

  useEffect(() => {
    if (!paused) inputRef.current?.focus({ preventScroll: true });
  }, [paused, game.index]);

  const submit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      if (busy.current) return;
      busy.current = true;
      try {
        const t = Date.now();
        const out = submitAnswer(game, text, q, t, lexicon);
        if (out.result.kind === 'closed') return;
        if (out.result.kind === 'empty') {
          setLast({ result: out.result, text });
          return;
        }
        setLast({ result: out.result, text });
        setActiveGame(out.state);
        if (out.result.kind === 'accepted') {
          play('correct', settings);
        } else {
          if (out.result.kind === 'incorrect' || out.result.kind === 'unrecognized' || out.result.kind === 'multiple') play('incorrect', settings);
          if (out.result.kind === 'unrecognized') {
            toast('Oops, that answer isn’t on our sheet');
            reportMissed(q.id, text);
          }
          setText('');
          inputRef.current?.focus();
        }
      } finally {
        busy.current = false;
      }
    },
    [game, text, q, lexicon, setActiveGame, settings],
  );

  const choose = (idx: number) => {
    if (busy.current) return;
    busy.current = true;
    const next = chooseClarification(game, idx, last?.text ?? '', q, Date.now());
    setActiveGame(next);
    if (next.runs[next.index].status === 'correct') play('correct', settings);
    busy.current = false;
  };

  const attempts = run.attempts.slice().reverse();
  const ambiguous = last && last.result.kind === 'ambiguous' && !closed ? last.result : null;

  return (
    <div className="anim-fade">
      <section className="card q-card" aria-labelledby="qtext">
        <div className="q-meta">
          {/* The numbered squares above already show progress; survival has none, so it keeps a count. */}
          {game.config.mode === 'survival' && <span className="q-num">Question {game.index + 1}</span>}
          <span className="q-specialty">{q.category ?? q.subspecialty}</span>
        </div>
        <h2 id="qtext" className="q-text">{spell(q.question)}</h2>
        {remaining != null && (
          <>
            <div className={`timer-bar ${level}`} aria-hidden="true"><div style={{ width: `${Math.max(0, frac * 100)}%` }} /></div>
            <div className="spread small">
              <span className="muted">{paused ? 'Paused' : level === 'crit' ? 'Hurry!' : 'Time remaining'}</span>
              <span className={`timer-num ${level}`} role="timer" aria-live={secs != null && secs <= 5 ? 'assertive' : 'off'} aria-label={`${secs} seconds left`}>
                {secs}s
              </span>
            </div>
          </>
        )}
        {paused ? (
          <div className="center mt">
            <button className="btn primary block" onClick={() => setActiveGame(resumeQuestion(game, Date.now()))}>Resume</button>
          </div>
        ) : (
          <form className="answer-form" onSubmit={submit} autoComplete="off">
            <label htmlFor="answer" className="sr-only">Your answer</label>
            <input
              id="answer"
              ref={inputRef}
              className="input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={closed ? '' : 'Type one answer'}
              disabled={closed}
              maxLength={MAX_INPUT_LENGTH}
              enterKeyHint="go"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              aria-describedby="answer-status"
            />
            <button className="btn primary" type="submit" disabled={closed || !text.trim()} aria-label="Submit answer">
              <Icon name="check" />
            </button>
          </form>
        )}
        <div id="answer-status" className="sr-only" aria-live="polite">
          {last ? describe(last.result, last.text) : ''}
        </div>
        {last?.result.kind === 'empty' && <p className="small muted" style={{ marginTop: 8 }}>Type an answer first.</p>}
        {last?.result.kind === 'tooLong' && <p className="small muted" style={{ marginTop: 8 }}>That's too long. Keep it to one term.</p>}

        {ambiguous && (
          <div className="clarify" role="alert">
            <div className="small" style={{ fontWeight: 600, marginBottom: 8 }}>{spell(ambiguous.message)}</div>
            <div className="row wrap">
              {ambiguous.options.map((i) => (
                <button key={i} className="btn sm primary" onClick={() => choose(i)}>{spell(q.answers[i].canonicalAnswer)}</button>
              ))}
              <button className="btn sm" onClick={() => { setLast(null); inputRef.current?.focus(); }}>Neither</button>
            </div>
          </div>
        )}

        {attempts.length > 0 && (
          <ul className="attempts" aria-label="Your attempts">
            {attempts.map((a, i) => (
              <li key={i} className={`attempt ${a.kind}`}>
                <span className="a-icon" aria-hidden>{a.kind === 'accepted' || a.kind === 'chosen' ? '✓' : a.kind === 'unrecognized' ? '?' : a.kind === 'ambiguous' || a.kind === 'vague' ? '…' : '✗'}</span>
                <span style={{ flex: 1 }}>
                  <span className="a-text">{a.text}</span>{' '}
                  <span className="muted">— {attemptLabel(a.kind)}</span>
                  {a.kind === 'vague' && <VagueNote q={q} text={a.text} />}
                </span>
              </li>
            ))}
          </ul>
        )}

        {hint && q.hint && <div className="clarify small" style={{ borderColor: 'var(--warn)', background: 'var(--warn-soft)' }}>💡 {spell(q.hint)}</div>}
      </section>

      <div className="game-actions">
        {!closed && !isZen && (
          <button className="btn" onClick={() => setActiveGame(skipQuestion(game, Date.now()))}>
            <Icon name="skip" size={18} /> Skip
          </button>
        )}
        {!closed && game.config.allowPause && remaining != null && (
          <button className="btn" onClick={() => setActiveGame(pauseQuestion(game, Date.now()))}>
            <Icon name="pause" size={18} /> Pause
          </button>
        )}
        {game.config.allowHints && !closed && q.hint && !hint && (
          <button className="btn" onClick={() => { setHint(true); setActiveGame(useHint(game)); }}>
            <Icon name="bulb" size={18} /> Hint
          </button>
        )}
        {game.config.allowReveal && !closed && (
          <button className="btn" onClick={() => setActiveGame(revealAnswers(game, Date.now()))}>
            <Icon name="eye" size={18} /> Reveal
          </button>
        )}
      </div>

      {isZen && <ZenPanel game={game} q={q} />}
    </div>
  );
}

function attemptLabel(kind: string): string {
  switch (kind) {
    case 'accepted':
    case 'chosen':
      return 'accepted';
    case 'incorrect':
      return 'not correct for this one';
    case 'unrecognized':
      return 'not on our sheet';
    case 'ambiguous':
      return 'needs clarifying';
    case 'vague':
      return 'too general, be more specific';
    case 'multiple':
      return 'one answer at a time, please';
    default:
      return kind;
  }
}

function describe(r: MatchResult, text: string): string {
  if (r.kind === 'accepted') return `${text} accepted.`;
  if (r.kind === 'ambiguous' || r.kind === 'vague' || r.kind === 'multiple' || r.kind === 'unrecognized') return `${text}: ${r.message}`;
  if (r.kind === 'incorrect') return `${text} is not correct for this question.`;
  return '';
}

function VagueNote({ q, text }: { q: Question; text: string }) {
  const spell = useSpell();
  const { lexicon } = useApp();
  const r = submitless(q, text, lexicon);
  if (r?.kind !== 'vague') return null;
  return <div className="small muted" style={{ marginTop: 2 }}>{spell(r.message)}</div>;
}

import { matchAnswer } from '../../engine/match.ts';
function submitless(q: Question, text: string, lexicon: any): MatchResult | null {
  try {
    return matchAnswer(text, q, lexicon);
  } catch {
    return null;
  }
}

function ZenPanel({ game, q }: { game: GameState; q: Question }) {
  const { setActiveGame } = useApp();
  const run = game.runs[game.index];
  const closed = run.status !== 'active' && run.status !== 'pending';
  return (
    <div className="mt stack">
      {closed && <FeedbackView q={q} run={run} revealDarkHorse={true} />}
      <div className="row sticky-bottom">
        <button className="btn" disabled={game.index === 0} onClick={() => setActiveGame(goToQuestion(game, game.index - 1, Date.now()))}>
          <Icon name="back" size={18} /> Prev
        </button>
        <span className="muted small" style={{ flex: 1, textAlign: 'center' }}>{game.index + 1} / {game.runs.length}</span>
        {game.index < game.runs.length - 1 ? (
          <button className="btn primary" onClick={() => setActiveGame(goToQuestion(game, game.index + 1, Date.now()))}>Next</button>
        ) : (
          <button className="btn primary" onClick={() => setActiveGame(finishGame(game, Date.now()))}>Finish</button>
        )}
      </div>
    </div>
  );
}

/**
 * Between questions: what this answer earned (tier and carrots), then the player taps Next when ready.
 * No corrections or explanations here; the full review is on the results screen.
 */
function FeedbackStep({ game, q }: { game: GameState; q: Question }) {
  const api = useApp();
  const { setActiveGame } = api;
  const spell = useSpell();
  const run = game.runs[game.index];
  const ok = run.status === 'correct';
  const mine = ok && run.answerIndex != null ? q.answers[run.answerIndex] : null;
  const isSurvival = game.config.mode === 'survival';
  const lostLife = isSurvival && !ok;
  const done = useRef(false);

  const next = useCallback(() => {
    if (done.current) return;
    done.current = true;
    let g = game;
    if (g.config.mode === 'survival' && (g.livesLeft ?? 0) > 0 && g.index >= g.runs.length - 1) {
      const id = nextSurvivalId(api, g);
      if (!id) {
        setActiveGame(finishGame(g, Date.now()));
        return;
      }
      g = appendQuestion(g, id);
    }
    setActiveGame(nextQuestion(g, Date.now()));
  }, [game, api, setActiveGame]);

  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    btnRef.current?.focus({ preventScroll: true });
  }, [game.index]);

  const isLast = isSurvival ? (game.livesLeft ?? 0) <= 0 : game.index >= game.runs.length - 1;
  const bird = hatchedOn(game, game.index);
  const typedDiffers = ok && mine && run.answerText && normalizeLoose(run.answerText) !== normalizeLoose(mine.canonicalAnswer);
  const missLabel = run.status === 'expired' ? "Time's up" : run.status === 'skipped' ? 'Skipped' : run.status === 'revealed' ? 'Answers revealed' : 'No seeds';

  return (
    <div className="anim-fade">
      <p className="q-text faded">{spell(q.question)}</p>
      {ok && mine ? (
        <div className={`earn tf-${mine.tier} anim-pop`} role="status" aria-live="polite">
          <div className="earn-top"><span>+{run.points}</span> <Seed size={18} />{run.hintUsed ? <span className="small"> – hint used, practice only</span> : null}</div>
          <div className="earn-body">
            <div className="earn-tier">{tierLine(mine.tier)}</div>
            <div className="earn-answer">{spell(mine.canonicalAnswer)}</div>
            {typedDiffers && <div className="earn-typed">You typed “{run.answerText}”</div>}
          </div>
        </div>
      ) : (
        <div className="earn miss anim-pop" role="status" aria-live="polite">
          <div className="earn-top"><span>+0</span> <Seed size={18} /></div>
          <div className="earn-body">
            <div className="earn-tier">{missLabel}</div>
            <div className="small muted">The answers are waiting for you on the results screen.</div>
          </div>
        </div>
      )}
      {lostLife && (
        <p className="small center" style={{ color: 'var(--danger)', fontWeight: 600 }}>
          {(game.livesLeft ?? 0) > 0 ? `Life lost. ${game.livesLeft} left.` : 'Out of lives!'}
        </p>
      )}
      {bird && <HatchedCard bird={bird} />}
      <div className="sticky-bottom">
        <button ref={btnRef} className="btn primary block next-btn" onClick={next}>
          <span>{isLast ? 'See results' : 'Next question'}</span>
          {!isLast && !isSurvival && <span className="next-sub">{game.index + 2} of {game.runs.length} →</span>}
        </button>
      </div>
    </div>
  );
}
