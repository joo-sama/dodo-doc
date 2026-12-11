/** Mini-games: Stitch, Odds, Clinical Triads, Connections, Clinical Detective. */
import React, { useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { CarrotCount, PageHead, useSpell } from '../components.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { MINIGAMES } from '../../data/minigames.ts';
import { matchAnswer } from '../../engine/match.ts';
import { shuffle } from '../../engine/random.ts';
import type { Question } from '../../engine/types.ts';
import { play } from '../sound.ts';

const GAMES = [
  { id: 'stitch', name: 'Stitch', desc: 'Find the one word that completes every term.', icon: 'puzzle', count: () => MINIGAMES.stitch.length },
  { id: 'odds', name: 'Odds', desc: 'Estimate a number. Closer earns more.', icon: 'target', count: () => MINIGAMES.odds.length },
  { id: 'triads', name: 'Clinical Triads', desc: 'Recall the components, or name the triad.', icon: 'sparkle', count: () => MINIGAMES.triads.length },
  { id: 'connections', name: 'Connections', desc: 'What links these terms?', icon: 'list', count: () => MINIGAMES.connections.length },
  { id: 'detective', name: 'Clinical Detective', desc: 'Diagnose from as few clues as possible.', icon: 'search', count: () => MINIGAMES.detective.length },
];

export function MiniHub() {
  const { data } = useApp();
  const recs = data.meta.minigames ?? {};
  return (
    <div>
      <PageHead title="Mini-games" />
      <p className="small muted">Quick side games. Five rounds each, scored out of 500 carrots. They're separate from your main statistics.</p>
      <div className="stack">
        {GAMES.map((g) => (
          <button key={g.id} className="card card-link row" onClick={() => navigate(`/mini/${g.id}`)}>
            <span className="mode-icon" style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'var(--surface-2)', color: 'var(--green)', flex: 'none' }}><Icon name={g.icon} /></span>
            <span style={{ flex: 1 }}>
              <strong>{g.name}</strong>
              <span className="small muted" style={{ display: 'block' }}>{g.desc}</span>
              <span className="tiny faint">{g.count()} puzzles{recs[g.id] ? ` · played ${recs[g.id].played} · best ${recs[g.id].best}` : ''}</span>
            </span>
          </button>
        ))}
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

const ROUNDS = 5;

function useSession<T>(items: T[]) {
  const [order] = useState(() => shuffle(items).slice(0, Math.min(ROUNDS, items.length)));
  const [i, setI] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  return { order, i, item: order[i], scores, finish: (n: number) => setScores((s) => [...s, n]), next: () => setI((x) => x + 1), done: i >= order.length };
}

function Shell({ title, children, scores, total, done, onAgain, gameId }: { title: string; children: React.ReactNode; scores: number[]; total: number; done: boolean; onAgain: () => void; gameId: string }) {
  const { recordMini, settings } = useApp();
  const recorded = useRef(false);
  const sum = scores.reduce((a, b) => a + b, 0);
  if (done && !recorded.current) {
    recorded.current = true;
    setTimeout(() => {
      recordMini(gameId, sum);
      play('reward', settings);
    }, 0);
  }
  return (
    <div>
      <PageHead title={title} back="/mini" right={<CarrotCount n={sum} />} />
      {!done && <div className="small muted" style={{ marginBottom: 8 }}>Round {Math.min(scores.length + 1, total)} of {total}</div>}
      {done ? (
        <div className="card center anim-pop">
          <h2>Finished</h2>
          <div className="big-score">{sum}</div>
          <p className="muted">out of {total * 100} carrots</p>
          <div className="grid2">
            <button className="btn primary" onClick={onAgain}>Play again</button>
            <button className="btn" onClick={() => navigate('/mini')}>Mini-games</button>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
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

function Reveal({ ok, points, answer, explanation, extra, onNext }: { ok: boolean; points: number; answer: string; explanation: string; extra?: React.ReactNode; onNext: () => void }) {
  const spell = useSpell();
  return (
    <div className="stack mt anim-fade">
      <div className={`result-banner ${ok ? 'ok' : 'no'}`} role="status">
        <div style={{ flex: 1 }}>
          <div className="small muted">{ok ? 'Correct' : 'Answer'}</div>
          <strong>{spell(answer)}</strong>
        </div>
        <CarrotCount n={points} size={20} />
      </div>
      <p className="small" style={{ margin: 0 }}>{spell(explanation)}</p>
      {extra}
      <button className="btn primary block" onClick={onNext} autoFocus>Next</button>
    </div>
  );
}

export function MiniGame({ id }: { id: string }) {
  const [key, setKey] = useState(0);
  const again = () => setKey((k) => k + 1);
  switch (id) {
    case 'stitch': return <Stitch key={key} onAgain={again} />;
    case 'odds': return <Odds key={key} onAgain={again} />;
    case 'triads': return <Triads key={key} onAgain={again} />;
    case 'connections': return <Connections key={key} onAgain={again} />;
    case 'detective': return <Detective key={key} onAgain={again} />;
    default: return <p>Unknown game.</p>;
  }
}

function Attempts({ list }: { list: string[] }) {
  if (!list.length) return null;
  return <ul className="attempts">{list.map((a, i) => <li key={i} className="attempt incorrect"><span className="a-icon" aria-hidden>✗</span><span>{a}</span></li>)}</ul>;
}

function Stitch({ onAgain }: { onAgain: () => void }) {
  const s = useSession(MINIGAMES.stitch);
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
  return (
    <Shell title="Stitch" scores={s.scores} total={s.order.length} done={s.done} onAgain={onAgain} gameId="stitch">
      {it && (
        <div className="card">
          <p className="small muted" style={{ marginTop: 0 }}>One word completes all of these. 3 tries.</p>
          <div className="stack">{it.clues.map((c, i) => <div key={i} className="q-text" style={{ fontSize: '1.2rem' }}>{spell(c)}</div>)}</div>
          {!result && <GuessBox onGuess={guess} />}
          <Attempts list={wrong} />
          {!result && <button className="btn sm ghost mt" onClick={() => end(false)}>Give up</button>}
          {result && <Reveal ok={result.ok} points={result.pts} answer={it.answer} explanation={it.explanation} onNext={() => { s.finish(result.pts); s.next(); setWrong([]); setResult(null); }} />}
        </div>
      )}
    </Shell>
  );
}

function Odds({ onAgain }: { onAgain: () => void }) {
  const s = useSession(MINIGAMES.odds);
  const spell = useSpell();
  const [val, setVal] = useState<number | null>(null);
  const [res, setRes] = useState<{ pts: number; guess: number } | null>(null);
  const it = s.item;
  const score = (g: number) => {
    const d = Math.abs(g - it.answer);
    if (d <= it.tolerance) return 100;
    const zero = Math.max(it.tolerance * 4, (it.max - it.min) / 4);
    return Math.max(0, Math.round((100 * (1 - (d - it.tolerance) / zero)) / 5) * 5);
  };
  const current = val ?? Math.round((it?.min + it?.max) / 2);
  return (
    <Shell title="Odds" scores={s.scores} total={s.order.length} done={s.done} onAgain={onAgain} gameId="odds">
      {it && (
        <div className="card">
          <p className="q-text" style={{ fontSize: '1.15rem' }}>{spell(it.question)}</p>
          {!res ? (
            <div className="stack mt">
              <div className="center"><span className="big-score">{current}</span> <span className="muted">{it.unit}</span></div>
              <input type="range" min={it.min} max={it.max} step={(it.max - it.min) > 50 ? 1 : (it.max - it.min) > 5 ? 0.5 : 0.1} value={current} onChange={(e) => setVal(Number(e.target.value))} aria-label="Your estimate" style={{ width: '100%' }} />
              <input className="input" type="number" inputMode="decimal" value={current} onChange={(e) => setVal(Number(e.target.value))} aria-label="Your estimate (number)" />
              <button className="btn primary block" onClick={() => { const p = score(current); setRes({ pts: p, guess: current }); }}>Lock in</button>
            </div>
          ) : (
            <Reveal
              ok={res.pts === 100}
              points={res.pts}
              answer={`${it.answer} ${it.unit}`}
              explanation={it.context}
              extra={<p className="small muted" style={{ margin: 0 }}>You said {res.guess} {it.unit}. Full marks within ±{it.tolerance}. Source: {it.source}</p>}
              onNext={() => { s.finish(res.pts); s.next(); setVal(null); setRes(null); }}
            />
          )}
        </div>
      )}
    </Shell>
  );
}

function Triads({ onAgain }: { onAgain: () => void }) {
  const s = useSession(MINIGAMES.triads);
  const spell = useSpell();
  const { lexicon } = useApp();
  const [mode] = useState(() => MINIGAMES.triads.map(() => (Math.random() < 0.6 ? 'recall' : 'name')));
  const [found, setFound] = useState<number[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [res, setRes] = useState<{ ok: boolean; pts: number } | null>(null);
  const it = s.item;
  const m = mode[s.i];
  const compQ = useMemo(() => it && asQuestion(it.id, it.components.map((c) => ({ term: c.term, aliases: c.aliases }))), [it]);
  const nameQ = useMemo(() => it && asQuestion(it.id + 'n', [{ term: it.name, aliases: [...it.nameAliases, it.condition] }]), [it]);
  const n = it?.components.length ?? 3;
  const finish = (f: number[], ok: boolean) => setRes({ ok, pts: m === 'recall' ? Math.round((100 * f.length) / n) : ok ? [100, 60, 30][wrong.length] ?? 0 : 0 });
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
    <Shell title="Clinical Triads" scores={s.scores} total={s.order.length} done={s.done} onAgain={onAgain} gameId="triads">
      {it && (
        <div className="card">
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
              <ul className="stack" style={{ paddingLeft: 18 }}>{it.components.map((c, i) => <li key={i} className="q-text" style={{ fontSize: '1.1rem' }}>{spell(c.term)}</li>)}</ul>
            </>
          )}
          {!res && <GuessBox onGuess={guess} />}
          <Attempts list={wrong} />
          {!res && <button className="btn sm ghost mt" onClick={() => finish(found, false)}>Give up</button>}
          {res && <Reveal ok={res.ok} points={res.pts} answer={`${it.name}: ${it.condition}`} explanation={it.explanation} extra={<p className="small muted" style={{ margin: 0 }}>{it.components.map((c) => c.term).join(' · ')}</p>} onNext={() => { s.finish(res.pts); s.next(); setFound([]); setWrong([]); setRes(null); }} />}
        </div>
      )}
    </Shell>
  );
}

function Connections({ onAgain }: { onAgain: () => void }) {
  const s = useSession(MINIGAMES.connections);
  const spell = useSpell();
  const { lexicon } = useApp();
  const [wrong, setWrong] = useState<string[]>([]);
  const [res, setRes] = useState<{ ok: boolean; pts: number } | null>(null);
  const it = s.item;
  const q = useMemo(() => it && asQuestion(it.id, [{ term: it.answer, aliases: it.aliases }]), [it]);
  const end = (ok: boolean) => setRes({ ok, pts: ok ? [100, 60, 30][wrong.length] ?? 0 : 0 });
  return (
    <Shell title="Connections" scores={s.scores} total={s.order.length} done={s.done} onAgain={onAgain} gameId="connections">
      {it && (
        <div className="card">
          <p className="small muted" style={{ marginTop: 0 }}>What connects these? 3 tries.</p>
          <div className="grid2">{it.terms.map((t, i) => <div key={i} className="card flat tight center" style={{ fontWeight: 600 }}>{spell(t)}</div>)}</div>
          {!res && <GuessBox onGuess={(t) => { const r = matchAnswer(t, q!, lexicon); if (r.kind === 'accepted') end(true); else { const w = [...wrong, t]; setWrong(w); if (w.length >= 3) setRes({ ok: false, pts: 0 }); } }} />}
          <Attempts list={wrong} />
          {!res && <button className="btn sm ghost mt" onClick={() => end(false)}>Give up</button>}
          {res && <Reveal ok={res.ok} points={res.pts} answer={it.answer} explanation={it.explanation} onNext={() => { s.finish(res.pts); s.next(); setWrong([]); setRes(null); }} />}
        </div>
      )}
    </Shell>
  );
}

function Detective({ onAgain }: { onAgain: () => void }) {
  const s = useSession(MINIGAMES.detective);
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
  return (
    <Shell title="Clinical Detective" scores={s.scores} total={s.order.length} done={s.done} onAgain={onAgain} gameId="detective">
      {it && (
        <div className="card">
          <p className="small muted" style={{ marginTop: 0 }}>A diagnosis on clue 1 earns 100 carrots, and each extra clue costs 20. A wrong guess reveals the next clue.</p>
          <ol className="stack" style={{ paddingLeft: 20 }}>
            {it.clues.slice(0, res ? it.clues.length : shown).map((c, i) => <li key={i} className="anim-fade">{spell(c)}</li>)}
          </ol>
          {!res && <GuessBox placeholder="Diagnosis…" onGuess={(t) => { const r = matchAnswer(t, q!, lexicon); if (r.kind === 'accepted') setRes({ ok: true, pts: ptsFor(shown) }); else { setWrong([...wrong, t]); more(); } }} />}
          <Attempts list={wrong} />
          {!res && <button className="btn sm mt" onClick={more}>{shown >= it.clues.length ? 'Give up' : `Next clue (${shown + 1}/${it.clues.length})`}</button>}
          {res && <Reveal ok={res.ok} points={res.pts} answer={it.answer} explanation={it.explanation} onNext={() => { s.finish(res.pts); s.next(); setShown(1); setWrong([]); setRes(null); }} />}
        </div>
      )}
    </Shell>
  );
}
