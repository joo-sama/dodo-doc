/** Mini-games: Missing Word, Ballpark, Clinical Triads, Connections, Clinical Detective. Once a day each. */
import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { CarrotCount, PageHead, useSpell } from '../components.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { MINIGAMES } from '../../data/minigames.ts';
import { matchAnswer } from '../../engine/match.ts';
import { dailyChance, dailyPick, MINI_ROUNDS } from '../../engine/minigames.ts';
import { msUntilMidnight } from '../../engine/dates.ts';
import { APP } from '../../config.ts';
import type { Question } from '../../engine/types.ts';
import { play } from '../sound.ts';

export const GAMES = [
  { id: 'stitch', name: 'Missing Word', desc: 'One word completes every term. Find it.', icon: 'puzzle' },
  { id: 'odds', name: 'Ballpark', desc: 'Estimate a number. Get close to earn the seed.', icon: 'target' },
  { id: 'triads', name: 'Clinical Triads', desc: 'Recall the components, or name the triad.', icon: 'sparkle' },
  { id: 'connections', name: 'Connections', desc: 'What links these terms?', icon: 'list' },
  { id: 'detective', name: 'Clinical Detective', desc: 'Diagnose from as few clues as possible.', icon: 'search' },
];

/** How many of today's mini-games are still to finish. */
export function useMinisLeft() {
  const { data, today } = useApp();
  return GAMES.filter((g) => !(data.meta.minigames?.[g.id]?.day?.date === today && data.meta.minigames?.[g.id]?.day?.done)).length;
}

function useCountdown() {
  const { settings } = useApp();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  const left = msUntilMidnight(now, settings.timezone);
  return [left / 3600000, (left / 60000) % 60, (left / 1000) % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':');
}

export function MiniHub() {
  const { data, today } = useApp();
  const recs = data.meta.minigames ?? {};
  const next = useCountdown();
  return (
    <div>
      <PageHead title="Mini-games" />
      <p><span className="hero-timer"><Icon name="clock" size={14} /> New puzzles in {next}</span></p>
      <div className="stack">
        {GAMES.map((g) => {
          const day = recs[g.id]?.day?.date === today ? recs[g.id]!.day! : null;
          const sum = day ? day.scores.reduce((a, b) => a + b, 0) : 0;
          return (
            <button key={g.id} className="card card-link row" style={{ display: 'flex' }} onClick={() => navigate(`/mini/${g.id}`)}>
              <span style={{ flex: 1 }}>
                <strong>{g.name}</strong>
                <span className="small muted" style={{ display: 'block' }}>{g.desc}</span>
              </span>
              {day?.done ? <span className="pill green">✓ {sum}</span> : day ? <span className="pill carrot">{day.scores.length}/{MINI_ROUNDS}</span> : <span className="btn sm">Play</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Wrap a free-text target as a one-answer question so the main matcher (fuzzy, spelling) applies. */
function asQuestion(id: string, answers: { term: string; aliases: string[] }[]): Question {
  return {
    id, question: '', specialty: 'Internal Medicine', subspecialty: '', tags: [], questionType: 'Other', difficulty: 'Basic',
    answers: answers.map((a) => ({ canonicalAnswer: a.term, aliases: a.aliases, tier: 'Professor', points: 100, darkHorse: false, explanation: '' })),
    incorrectAnswers: [], explanation: '', references: [], reviewStatus: 'Unreviewed',
  };
}

/** Today's puzzles for one game, with progress saved after every round (so leaving doesn't reset it). */
function useSession<T>(items: T[], gameId: string) {
  const { data, today, saveMiniDay } = useApp();
  const order = useMemo(() => dailyPick(items, gameId, today, APP.archiveStart), [items, gameId, today]);
  const saved = data.meta.minigames?.[gameId]?.day;
  const start = saved?.date === today ? saved.scores : [];
  const [scores, setScores] = useState<number[]>(start);
  const [i, setI] = useState(start.length);
  return {
    order, i, item: order[i], scores, done: i >= order.length,
    /** Record a round: 1 seed if it was won, else 0. */
    finish: (r: { ok: boolean }) => {
      const next = [...scores, r.ok ? 1 : 0];
      setScores(next);
      saveMiniDay(gameId, today, next, next.length >= order.length);
    },
    next: () => setI((x) => x + 1),
  };
}

function Shell({ title, children, scores, total, done }: { title: string; children: React.ReactNode; scores: number[]; total: number; done: boolean }) {
  const { settings } = useApp();
  const next = useCountdown();
  const sum = scores.reduce((a, b) => a + b, 0);
  const [started, setStarted] = useState(scores.length > 0);
  const info = GAMES.find((g) => g.name === title);
  useEffect(() => { if (done) play('reward', settings); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <PageHead title={title} back="/mini" right={<CarrotCount n={sum} />} />
      {!done && started && <div className="small muted" style={{ marginBottom: 8 }}>Round {Math.min(scores.length + 1, total)} of {total}</div>}
      {!done && !started ? (
        <div className="card center anim-fade" style={{ padding: '28px 18px' }}>
          <h2>{title}</h2>
          {info && <p>{info.desc}</p>}
          <p className="small muted" style={{ maxWidth: 420, margin: '0 auto 18px' }}>
            {total} timed rounds, 1 seed per round. Just for fun: mini-games don’t earn a bird or count towards your streak.
          </p>
          <button className="btn primary block" autoFocus onClick={() => setStarted(true)}>Start</button>
        </div>
      ) : done ? (
        <div className="card center anim-pop">
          <h2>Done for today</h2>
          <div className="big-score">{sum}</div>
          <p className="muted">out of {total} seeds</p>
          <p><span className="hero-timer"><Icon name="clock" size={14} /> New puzzles in {next}</span></p>
          <div className="grid2">
            <button className="btn primary" onClick={() => navigate('/mini')}>More games</button>
            <button className="btn" onClick={() => navigate('/')}>Home</button>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

/** Seconds per round, by how much there is to read and do. */
const ROUND_SECONDS = { stitch: 30, odds: 15, triadsName: 30, triadsRecall: 45, connections: 30, detective: 45 } as const;

/**
 * A countdown for one round. Restarts when `roundKey` changes; calls `onExpire` once when time runs out
 * while `running`. Time keeps going if the player looks away.
 */
function useRoundTimer(seconds: number, roundKey: string, running: boolean, onExpire: () => void) {
  const [clock, setClock] = useState(() => ({ key: roundKey, deadline: Date.now() + seconds * 1000 }));
  const [now, setNow] = useState(Date.now());
  const fresh = clock.key !== roundKey;
  useEffect(() => { if (fresh) setClock({ key: roundKey, deadline: Date.now() + seconds * 1000 }); }, [fresh, roundKey, seconds]);
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(t);
  }, [running]);
  const left = fresh ? seconds * 1000 : Math.max(0, clock.deadline - now);
  const expire = React.useRef(onExpire);
  expire.current = onExpire;
  const out = running && !fresh && left === 0;
  useEffect(() => { if (out) expire.current(); }, [out]);
  return { left, total: seconds * 1000 };
}

function RoundTimer({ left, total }: { left: number; total: number }) {
  const secs = Math.ceil(left / 1000);
  const level = secs <= 5 ? 'crit' : secs <= 10 ? 'low' : '';
  return (
    <>
      <div className={`timer-bar ${level}`} aria-hidden="true"><div style={{ width: `${Math.max(0, (left / total) * 100)}%` }} /></div>
      <div className="spread small" style={{ marginBottom: 10 }}>
        <span className="muted">{level === 'crit' ? 'Hurry!' : 'Time remaining'}</span>
        <span className={`timer-num ${level}`} role="timer" aria-live={secs <= 5 ? 'assertive' : 'off'} aria-label={`${secs} seconds left`}>{secs}s</span>
      </div>
    </>
  );
}

function GuessBox({ onGuess, disabled, placeholder = 'Your answer…', inputMode }: { onGuess: (t: string) => void; disabled?: boolean; placeholder?: string; inputMode?: 'decimal' | 'text' }) {
  const [t, setT] = useState('');
  return (
    <form className="answer-form" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onGuess(t.trim()); setT(''); } }}>
      <input className="input" value={t} onChange={(e) => setT(e.target.value)} disabled={disabled} placeholder={placeholder} inputMode={inputMode} enterKeyHint="go" autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off" aria-label="Your answer" autoFocus />
      <button className="btn primary" disabled={disabled || !t.trim()} aria-label="Submit"><Icon name="check" /></button>
    </form>
  );
}

function Reveal({ ok, points, answer, extra, onNext }: { ok: boolean; points: number; answer: string; explanation?: string; extra?: React.ReactNode; onNext: () => void }) {
  const spell = useSpell();
  return (
    <div className="stack mt anim-fade">
      <div className={`result-banner ${ok ? 'ok' : 'no'}`} role="status">
        <div style={{ flex: 1 }}>
          <div className="small muted">{ok ? 'Correct' : 'Answer'}</div>
          <strong>{spell(answer)}</strong>
        </div>
        <CarrotCount n={ok ? 1 : 0} size={20} />
      </div>
      {extra}
      <button className="btn primary block" onClick={onNext} autoFocus>Next</button>
    </div>
  );
}

export function MiniGame({ id }: { id: string }) {
  switch (id) {
    case 'stitch': return <Stitch />;
    case 'odds': return <Odds />;
    case 'triads': return <Triads />;
    case 'connections': return <Connections />;
    case 'detective': return <Detective />;
    default: return <p>Unknown game.</p>;
  }
}

function Attempts({ list }: { list: string[] }) {
  if (!list.length) return null;
  return <ul className="attempts">{list.map((a, i) => <li key={i} className="attempt incorrect"><span className="a-icon" aria-hidden>✗</span><span>{a}</span></li>)}</ul>;
}

function Stitch() {
  const s = useSession(MINIGAMES.stitch, 'stitch');
  const spell = useSpell();
  const { lexicon } = useApp();
  const [wrong, setWrong] = useState<string[]>([]);
  const [result, setResult] = useState<{ ok: boolean; pts: number } | null>(null);
  const it = s.item;
  const q = useMemo(() => it && asQuestion(it.id, [{ term: it.answer, aliases: it.aliases }]), [it]);
  const guess = (t: string) => {
    const r = matchAnswer(t, q!, lexicon);
    if (r.kind === 'accepted') return end(true);
    const w = [...wrong, t];
    setWrong(w);
    if (w.length >= 3) end(false);
  };
  const end = (ok: boolean) => {
    const pts = ok ? [100, 60, 30][wrong.length] ?? 0 : 0;
    setResult({ ok, pts });
  };
  const timer = useRoundTimer(ROUND_SECONDS.stitch, String(s.i), !!it && !result, () => end(false));
  return (
    <Shell title="Missing Word" scores={s.scores} total={s.order.length} done={s.done}>
      {it && (
        <div className="card">
          {!result && <RoundTimer {...timer} />}
          <p className="small muted" style={{ marginTop: 0 }}>One word completes all of these. 3 tries.</p>
          <div className="stack">{it.clues.map((c, i) => <div key={i} className="q-text" >{spell(c)}</div>)}</div>
          {!result && <GuessBox onGuess={guess} />}
          <Attempts list={wrong} />
          {!result && <button className="btn sm ghost mt" onClick={() => end(false)}>Give up</button>}
          {result && <Reveal ok={result.ok} points={result.pts} answer={it.answer} explanation={it.explanation} onNext={() => { s.finish(result); s.next(); setWrong([]); setResult(null); }} />}
        </div>
      )}
    </Shell>
  );
}

function Odds() {
  const s = useSession(MINIGAMES.odds, 'odds');
  const spell = useSpell();
  const [val, setVal] = useState<number | null>(null);
  const [res, setRes] = useState<{ pts: number; guess: number } | null>(null);
  const it = s.item;
  /** Within this distance of the answer wins the seed. */
  const closeBy = it ? Math.round((it.tolerance + Math.max(it.tolerance * 4, (it.max - it.min) / 4) / 2) * 10) / 10 : 0;
  const score = (g: number) => (Math.abs(g - it.answer) <= closeBy ? 100 : 0);
  const current = val ?? Math.round((it?.min + it?.max) / 2);
  const timer = useRoundTimer(ROUND_SECONDS.odds, String(s.i), !!it && !res, () => setRes({ pts: score(current), guess: current }));
  return (
    <Shell title="Ballpark" scores={s.scores} total={s.order.length} done={s.done}>
      {it && (
        <div className="card">
          {!res && <RoundTimer {...timer} />}
          <p className="q-text">{spell(it.question)}</p>
          {!res ? (
            <div className="stack mt">
              <div className="center"><span className="big-score">{current}</span> <span className="muted">{it.unit}</span></div>
              <input type="range" min={it.min} max={it.max} step={(it.max - it.min) > 50 ? 1 : (it.max - it.min) > 5 ? 0.5 : 0.1} value={current} onChange={(e) => setVal(Number(e.target.value))} aria-label="Your estimate" style={{ width: '100%' }} />
              <input className="input" type="number" inputMode="decimal" value={current} onChange={(e) => setVal(Number(e.target.value))} aria-label="Your estimate (number)" />
              <button className="btn primary block" onClick={() => { const p = score(current); setRes({ pts: p, guess: current }); }}>Lock in</button>
            </div>
          ) : (
            <Reveal
              ok={res.pts > 0}
              points={res.pts}
              answer={`${it.answer} ${it.unit}`}
              explanation={it.context}
              extra={<p className="small muted" style={{ margin: 0 }}>You said {res.guess} {it.unit}. Anything within ±{closeBy} wins the seed. Source: {it.source}</p>}
              onNext={() => { s.finish({ ok: res.pts > 0 }); s.next(); setVal(null); setRes(null); }}
            />
          )}
        </div>
      )}
    </Shell>
  );
}

function Triads() {
  const s = useSession(MINIGAMES.triads, 'triads');
  const spell = useSpell();
  const { lexicon } = useApp();
  const { today } = useApp();
  const [found, setFound] = useState<number[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [res, setRes] = useState<{ ok: boolean; pts: number } | null>(null);
  const it = s.item;
  const m = it && dailyChance(it.id, today) < 0.6 ? 'recall' : 'name';
  const compQ = useMemo(() => it && asQuestion(it.id, it.components.map((c) => ({ term: c.term, aliases: c.aliases }))), [it]);
  const nameQ = useMemo(() => it && asQuestion(it.id + 'n', [{ term: it.name, aliases: [...it.nameAliases, it.condition] }]), [it]);
  const n = it?.components.length ?? 3;
  const finish = (f: number[], ok: boolean) => setRes({ ok, pts: m === 'recall' ? Math.round((100 * f.length) / n) : ok ? [100, 60, 30][wrong.length] ?? 0 : 0 });
  const timer = useRoundTimer(m === 'recall' ? ROUND_SECONDS.triadsRecall : ROUND_SECONDS.triadsName, String(s.i), !!it && !res, () => finish(found, false));
  const guess = (t: string) => {
    if (m === 'recall') {
      const r = matchAnswer(t, compQ!, lexicon);
      if (r.kind === 'accepted' && !found.includes(r.answerIndex)) {
        const f = [...found, r.answerIndex];
        setFound(f);
        if (f.length === n) finish(f, true);
      } else {
        const w = [...wrong, t];
        setWrong(w);
        if (w.length >= 4) finish(found, false);
      }
    } else {
      const r = matchAnswer(t, nameQ!, lexicon);
      if (r.kind === 'accepted') finish([], true);
      else {
        const w = [...wrong, t];
        setWrong(w);
        if (w.length >= 3) finish([], false);
      }
    }
  };
  return (
    <Shell title="Clinical Triads" scores={s.scores} total={s.order.length} done={s.done}>
      {it && (
        <div className="card">
          {!res && <RoundTimer {...timer} />}
          {m === 'recall' ? (
            <>
              <p className="small muted" style={{ marginTop: 0 }}>Name the {n} components, in any order. 4 wrong guesses allowed.</p>
              <p className="q-text">{spell(it.name)}</p>
              <div className="row wrap mt">
                {it.components.map((c, i) => <span key={i} className={`pill ${found.includes(i) ? 'green' : ''}`}>{found.includes(i) || res ? spell(c.term) : '?'}</span>)}
              </div>
            </>
          ) : (
            <>
              <p className="small muted" style={{ marginTop: 0 }}>Name the triad, or the condition it describes. 3 tries.</p>
              <ul className="stack" style={{ paddingLeft: 18 }}>{it.components.map((c, i) => <li key={i} className="q-text">{spell(c.term)}</li>)}</ul>
            </>
          )}
          {!res && <GuessBox onGuess={guess} />}
          <Attempts list={wrong} />
          {!res && <button className="btn sm ghost mt" onClick={() => finish(found, false)}>Give up</button>}
          {res && <Reveal ok={res.ok} points={res.pts} answer={`${it.name}: ${it.condition}`} explanation={it.explanation} extra={<p className="small muted" style={{ margin: 0 }}>{it.components.map((c) => c.term).join(' – ')}</p>} onNext={() => { s.finish(res); s.next(); setFound([]); setWrong([]); setRes(null); }} />}
        </div>
      )}
    </Shell>
  );
}

function Connections() {
  const s = useSession(MINIGAMES.connections, 'connections');
  const spell = useSpell();
  const { lexicon } = useApp();
  const [wrong, setWrong] = useState<string[]>([]);
  const [res, setRes] = useState<{ ok: boolean; pts: number } | null>(null);
  const it = s.item;
  const q = useMemo(() => it && asQuestion(it.id, [{ term: it.answer, aliases: it.aliases }]), [it]);
  const end = (ok: boolean) => setRes({ ok, pts: ok ? [100, 60, 30][wrong.length] ?? 0 : 0 });
  const timer = useRoundTimer(ROUND_SECONDS.connections, String(s.i), !!it && !res, () => end(false));
  return (
    <Shell title="Connections" scores={s.scores} total={s.order.length} done={s.done}>
      {it && (
        <div className="card">
          {!res && <RoundTimer {...timer} />}
          <p className="small muted" style={{ marginTop: 0 }}>What connects these? 3 tries.</p>
          <div className="grid2">{it.terms.map((t, i) => <div key={i} className="card flat tight center" style={{ fontWeight: 600 }}>{spell(t)}</div>)}</div>
          {!res && <GuessBox onGuess={(t) => { const r = matchAnswer(t, q!, lexicon); if (r.kind === 'accepted') end(true); else { const w = [...wrong, t]; setWrong(w); if (w.length >= 3) setRes({ ok: false, pts: 0 }); } }} />}
          <Attempts list={wrong} />
          {!res && <button className="btn sm ghost mt" onClick={() => end(false)}>Give up</button>}
          {res && <Reveal ok={res.ok} points={res.pts} answer={it.answer} explanation={it.explanation} onNext={() => { s.finish(res); s.next(); setWrong([]); setRes(null); }} />}
        </div>
      )}
    </Shell>
  );
}

function Detective() {
  const s = useSession(MINIGAMES.detective, 'detective');
  const spell = useSpell();
  const { lexicon } = useApp();
  const [shown, setShown] = useState(1);
  const [wrong, setWrong] = useState<string[]>([]);
  const [res, setRes] = useState<{ ok: boolean; pts: number } | null>(null);
  const it = s.item;
  const q = useMemo(() => it && asQuestion(it.id, [{ term: it.answer, aliases: it.aliases }]), [it]);
  const ptsFor = (clues: number) => Math.max(20, 100 - (clues - 1) * 20);
  const more = () => {
    if (shown >= it.clues.length) setRes({ ok: false, pts: 0 });
    else setShown(shown + 1);
  };
  const timer = useRoundTimer(ROUND_SECONDS.detective, String(s.i), !!it && !res, () => setRes({ ok: false, pts: 0 }));
  return (
    <Shell title="Clinical Detective" scores={s.scores} total={s.order.length} done={s.done}>
      {it && (
        <div className="card">
          {!res && <RoundTimer {...timer} />}
          <p className="small muted" style={{ marginTop: 0 }}>Name the diagnosis before the clues run out. A wrong guess reveals the next clue.</p>
          <ol className="stack" style={{ paddingLeft: 20 }}>
            {it.clues.slice(0, res ? it.clues.length : shown).map((c, i) => <li key={i} className="anim-fade">{spell(c)}</li>)}
          </ol>
          {!res && <GuessBox placeholder="Diagnosis…" onGuess={(t) => { const r = matchAnswer(t, q!, lexicon); if (r.kind === 'accepted') setRes({ ok: true, pts: ptsFor(shown) }); else { setWrong([...wrong, t]); more(); } }} />}
          <Attempts list={wrong} />
          {!res && <button className="btn sm mt" onClick={more}>{shown >= it.clues.length ? 'Give up' : `Next clue (${shown + 1}/${it.clues.length})`}</button>}
          {res && <Reveal ok={res.ok} points={res.pts} answer={it.answer} explanation={it.explanation} onNext={() => { s.finish(res); s.next(); setShown(1); setWrong([]); setRes(null); }} />}
        </div>
      )}
    </Shell>
  );
}
