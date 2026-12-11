import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { AnimalArt, Seed } from '../Animals.tsx';
import { PageHead, fmtMs, pct, useSpell, useToast } from '../components.tsx';
import { animalInfo, EGG, RARE_BIRD, nextAnimal } from '../../engine/scoring.ts';
import { TierSquares, article, tierOfRun } from '../GameBits.tsx';
import { normalize } from '../../engine/normalize.ts';
import { generalStats } from '../../engine/stats.ts';
import { MODE_LABELS, type GameRecord } from '../../engine/game.ts';
import { FeedbackView } from '../Feedback.tsx';
import { Icon } from '../Icons.tsx';
import { play } from '../sound.ts';
import { launchDaily, launchPractice, launchSurvival, launchZen, oldestPlayable } from '../launch.ts';
import { countsForAviary } from '../../engine/aviary.ts';
import { useStart } from './Home.tsx';
import { APP } from '../../config.ts';
import { TIERS, TIER_POINTS, type Difficulty } from '../../engine/types.ts';

export function ResultsPage({ id, fresh }: { id: string; fresh: boolean }) {
  const api = useApp();
  const { data, qmap, settings, today } = api;
  const toast = useToast();
  const start = useStart();
  const spell = useSpell();
  const g = data.games.find((x) => x.id === id);
  const played = useRef(false);
  useEffect(() => {
    if (fresh && g && !played.current && (g.summary.animal || g.summary.darkHorse)) {
      played.current = true;
      play('reward', settings);
    }
  }, [fresh, g, settings]);
  if (!g) return <div className="card mt-lg center">Game not found. <button className="btn" onClick={() => navigate('/')}>Home</button></div>;
  const s = g.summary;
  const animal = s.animal ? animalInfo(s.animal) : null;
  const isStandard = g.runs.length === 7;
  const isSurvival = g.config.mode === 'survival';
  const others = data.games.filter((x) => x.id !== g.id && x.runs.length === 7 && x.config.mode !== 'zen' && x.config.mode !== 'survival');
  const prevBest = others.reduce((m, x) => Math.max(m, x.summary.total), 0);
  const isPB = isStandard && s.total > prevBest && others.length > 0;
  const stats = generalStats(data.games, today);
  const missed = g.runs.filter((r) => r.status !== 'correct').map((r) => r.qid);

  const next = nextAnimal(s.normalized);
  const shareText = () => {
    const emoji: Record<string, string> = { Student: '⬜', Foundation: '🟩', Registrar: '🟦', Consultant: '🟪', Professor: '🟨' };
    const squares = g.runs.map((r) => { const t = tierOfRun(r, qmap.get(r.qid)); return t ? emoji[t] : '⬛'; }).join('');
    const head = g.config.mode === 'daily' ? `${APP.name} · ${g.config.date}` : `${APP.name} · ${g.config.label ?? MODE_LABELS[g.config.mode]}`;
    const a = animal ? ` · ${animal.name}` : '';
    const dh = s.darkHorse ? ' · Rare answer ✦' : '';
    return `${head}\n${s.total}/${s.max} seeds${a}${dh}\n${squares}`;
  };

  const replayable = (m: string) => (m === 'daily' || m === 'archive') && !!g.config.date && g.config.date >= oldestPlayable(today);
  const canAgain = replayable(g.config.mode) || g.config.mode === 'survival' || g.config.mode === 'zen';
  const again = () => {
    const m = g.config.mode;
    if (m === 'survival') start(launchSurvival);
    else if (m === 'zen') start((a) => launchZen(a), true);
    else start((a) => launchDaily(a, g.config.date));
  };
  const keeps = countsForAviary(g);
  const copy = async () => {
    const t = shareText();
    try {
      await navigator.clipboard.writeText(t);
      toast('Summary copied (no questions or answers)');
    } catch {
      window.prompt('Copy your summary:', t);
    }
  };

  return (
    <div>
      <PageHead title={g.config.label ?? MODE_LABELS[g.config.mode]} back="/" />
      <section className="card animal-reveal" aria-live="polite">
        {animal ? (
          <>
            <div className={fresh ? 'anim-pop' : ''}><AnimalArt id={animal.id} size={156} title={animal.name} /></div>
            <h2 style={{ marginTop: 10, marginBottom: 4 }} className={fresh ? 'anim-fade' : ''}>{keeps ? `You raised ${article(animal.name)}` : `${animal.name}-level score`}</h2>
            <p className="muted small" style={{ margin: 0 }}>{keeps ? animal.message : 'Only the day’s own challenge, played on the day, adds a bird to your aviary. This one was for fun.'}</p>
          </>
        ) : isSurvival ? (
          <><div style={{ fontSize: 48 }} aria-hidden>♥</div><h2>Survival over</h2><p className="muted small">You answered {s.correct} question{s.correct === 1 ? '' : 's'} correctly.</p></>
        ) : g.config.mode === 'zen' ? (
          <><AnimalArt id="ostrich" size={110} /><h2>Zen session complete</h2><p className="muted small">Zen is for learning, so it doesn’t award seeds or birds.</p></>
        ) : (
          <><span className="no-bird"><AnimalArt id="chicken" size={120} title="" /></span><h2>No bird this time</h2><p className="muted small">{EGG.message}</p></>
        )}
        {g.config.mode === 'zen' ? (
          <div className="mt"><span className="big-score">{s.correct}</span><span className="muted"> / {g.runs.length} correct · no seeds in Zen</span></div>
        ) : (
          <div className="mt">
            <span className="big-score">{s.total}</span>
            <span className="muted"> / {isSurvival ? '∞' : s.max} seeds</span>
          </div>
        )}
        {!isStandard && !isSurvival && g.config.mode !== 'zen' && (
          <div className="small muted">Normalised to the 700 scale: <strong>{s.normalized}</strong> / 700</div>
        )}
        {!isSurvival && g.config.mode !== 'zen' && next && <div className="short-of"><Seed size={16} /> {next.min - s.normalized} short of {article(next.name)}</div>}
        {isPB && <div className="pill carrot mt">New personal best!</div>}
        {g.config.mode === 'daily' && g.config.official && <div className="small muted mt">Daily streak: {stats.currentStreak} 🔥</div>}
        {g.config.mode === 'daily' && !g.config.official && <div className="small muted mt">Practice replay: your official score is unchanged.</div>}
        <div className="mt"><TierSquares game={g} qmap={qmap} big /></div>
        <div className="grid2 mt">
          <button className="btn primary" onClick={copy}><Icon name="share" size={18} /> Share</button>
          <button className="btn" onClick={() => navigate('/aviary')}>Your aviary</button>
        </div>
      </section>

      {s.darkHorse && (
        <section className={`card mt row ${fresh ? 'anim-pop' : ''}`} style={{ background: '#1f2433', color: '#f3ead7', borderColor: '#d9a24a' }}>
          {g.config.mode === 'daily' && g.config.official ? <AnimalArt id="moa" size={56} title="Moa" /> : <span className="rare-star anim-glow" aria-hidden>✦</span>}
          <div>
            <div style={{ fontFamily: 'var(--serif)', fontWeight: 700, fontSize: '1.2rem', color: '#e8b968' }}>Rare answer found</div>
            <div className="small" style={{ color: '#e6dccb' }}>{g.config.mode === 'daily' && g.config.official ? 'A moa has moved into your aviary. They’ve been extinct for 600 years, so look after it.' : `${RARE_BIRD.message} Only a rare answer in the daily, on the day, brings a moa.`}</div>
          </div>
        </section>
      )}

      <div className="section-title">Your answers</div>
      <section className="card answers-list">
        {g.runs.map((r, i) => {
          const q = qmap.get(r.qid);
          const a = r.answerIndex != null && r.status === 'correct' ? q?.answers[r.answerIndex] : undefined;
          return (
            <button key={i} className="answer-row" onClick={() => navigate(`/review/${g.id}/${i}`)}>
              <span className="ar-num">{i + 1}</span>
              <span className="ar-main">
                <span className="ar-q">{q ? spell(q.question) : 'Question no longer available'}</span>
                <span className="ar-a">{a ? spell(a.canonicalAnswer) : <span className="muted">{r.status === 'expired' ? 'Time up' : r.status === 'revealed' ? 'Revealed' : 'Skipped'}</span>}{r.darkHorse && r.status === 'correct' && <span className="rare-tag">✦ Rare</span>}</span>
              </span>
              {a ? <span className={`tier-chip tf-${a.tier}`}>{a.tier}{g.config.mode === 'zen' ? '' : ` · ${r.points}`}</span> : <span className="tier-chip miss">0</span>}
            </button>
          );
        })}
      </section>

      <div className="grid3 mt">
        <div className="tile"><div className="v">{s.correct}/{g.runs.length}</div><div className="l">Correct</div></div>
        <div className="tile"><div className="v">{pct(s.accuracy)}</div><div className="l">Accuracy</div></div>
        <div className="tile"><div className="v">{fmtMs(s.avgResponseMs)}</div><div className="l">Avg time</div></div>
      </div>

      <AnswerSheets g={g} />

      <div className="stack mt">
        {canAgain && <button className="btn primary block" onClick={again}><Icon name="play" size={18} /> Play again</button>}
        <div className="grid2">
          <button className="btn" disabled={!missed.length} onClick={() => start((a) => launchPractice(a, missed, 'Missed questions'))}>Practise missed</button>
          <button className="btn" onClick={() => navigate('/')}>Home</button>
        </div>
      </div>
    </div>
  );
}

/** Every accepted answer for the game's questions, searchable. */
function AnswerSheets({ g }: { g: GameRecord }) {
  const { qmap } = useApp();
  const spell = useSpell();
  const [query, setQuery] = useState('');
  const nq = normalize(query);
  return (
    <>
      <div className="section-title">Full answer sheets</div>
      <div className="card">
        <label htmlFor="sheet-search" className="small" style={{ fontWeight: 700 }}>Was your answer on the sheet?</label>
        <input id="sheet-search" className="input mt-sm" placeholder="Search the answers" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
      </div>
      <div className="sheets mt-sm">
        {g.runs.map((r, i) => {
          const q = qmap.get(r.qid);
          if (!q) return null;
          const hits = (a: { canonicalAnswer: string; aliases: string[] }) => !nq || [a.canonicalAnswer, ...a.aliases].some((t) => normalize(t).includes(nq));
          const shown = q.answers.map((a, idx) => ({ a, idx })).filter(({ a }) => hits(a));
          if (nq && !shown.length) return null;
          return (
            <details key={i} className="sheet" open={!!nq}>
              <summary><span className="ar-num">{i + 1}</span><span>{spell(q.question)}</span><span className="small muted">{q.answers.length}</span></summary>
              {TIERS.slice().reverse().map((t) => {
                const list = shown.filter(({ a }) => a.tier === t);
                if (!list.length) return null;
                return (
                  <div key={t} className="sheet-tier">
                    <span className={`tier-chip tf-${t}`}>{t} · {TIER_POINTS[t]}</span>
                    <div className="sheet-answers">
                      {list.map(({ a, idx }) => (
                        <span key={idx} className={`sheet-a ${r.answerIndex === idx && r.status === 'correct' ? 'mine' : ''}`}>
                          {spell(a.canonicalAnswer)}{a.darkHorse ? ' ✦' : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </details>
          );
        })}
        {nq && !g.runs.some((r) => qmap.get(r.qid)?.answers.some((a) => [a.canonicalAnswer, ...a.aliases].some((t) => normalize(t).includes(nq)))) && (
          <p className="small muted center">No answer on these sheets matches “{query}”. If you think it should count, flag it from the question’s review page.</p>
        )}
      </div>
    </>
  );
}

export function ReviewPage({ id, index }: { id: string; index: number }) {
  const { data, qmap } = useApp();
  const g: GameRecord | undefined = data.games.find((x) => x.id === id);
  const [i, setI] = useState(index);
  useEffect(() => setI(index), [index]);
  if (!g) return <div className="card mt-lg">Game not found.</div>;
  const run = g.runs[i];
  const q = run && qmap.get(run.qid);
  return (
    <div>
      <PageHead title={`Review ${i + 1} of ${g.runs.length}`} back={`/results/${g.id}`} />
      {q ? <FeedbackView q={q} run={run} revealDarkHorse={true} /> : <p>Question no longer available.</p>}
      <div className="row sticky-bottom">
        <button className="btn" disabled={i === 0} onClick={() => navigate(`/review/${g.id}/${i - 1}`, true)}><Icon name="back" size={18} /> Previous</button>
        <span style={{ flex: 1 }} />
        {i < g.runs.length - 1 ? (
          <button className="btn primary" onClick={() => navigate(`/review/${g.id}/${i + 1}`, true)}>Next</button>
        ) : (
          <button className="btn primary" onClick={() => navigate(`/results/${g.id}`, true)}>Back to results</button>
        )}
      </div>
    </div>
  );
}
