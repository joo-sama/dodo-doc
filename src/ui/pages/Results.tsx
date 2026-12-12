import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { AnimalArt, Seed } from '../Animals.tsx';
import { PageHead, fmtMs, pct, useSpell } from '../components.tsx';
import { animalInfo, EGG, nextAnimal } from '../../engine/scoring.ts';
import { TierSquares, article } from '../GameBits.tsx';
import { generalStats } from '../../engine/stats.ts';
import { MODE_LABELS, type GameRecord } from '../../engine/game.ts';
import { FeedbackView } from '../Feedback.tsx';
import { Icon } from '../Icons.tsx';
import { play } from '../sound.ts';
import { launchDaily, launchPractice, oldestPlayable } from '../launch.ts';
import { countsForAviary } from '../../engine/aviary.ts';
import { useStart } from './Home.tsx';
import { useShare } from '../share.ts';
import { TIER_LABELS } from '../../engine/types.ts';

export function ResultsPage({ id, fresh }: { id: string; fresh: boolean }) {
  const api = useApp();
  const { data, qmap, settings, today } = api;
  const start = useStart();
  const spell = useSpell();
  const g = data.games.find((x) => x.id === id);
  const played = useRef(false);
  useEffect(() => {
    if (fresh && g && !played.current && g.summary.animal) {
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
  const replayable = (m: string) => (m === 'daily' || m === 'archive') && !!g.config.date && g.config.date >= oldestPlayable(today);
  const canAgain = replayable(g.config.mode);
  const again = () => start((a) => launchDaily(a, g.config.date));
  const keeps = countsForAviary(g);
  const { share } = useShare();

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
          <><AnimalArt id="duck" size={110} /><h2>Zen session complete</h2><p className="muted small">Zen is for learning, so it doesn’t award seeds or birds.</p></>
        ) : (
          <><span className="no-bird"><AnimalArt id="chicken" size={120} title="" /></span><h2>No bird this time</h2><p className="muted small">{EGG.message}</p></>
        )}
        {g.config.mode === 'zen' ? (
          <div className="mt"><span className="big-score">{s.correct}</span><span className="muted"> / {g.runs.length} correct – no seeds in Zen</span></div>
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
          <button className="btn primary" onClick={() => share(keeps ? s.animal : null)}><Icon name="share" size={18} /> Share</button>
          <button className="btn" onClick={() => navigate('/aviary')}>Your aviary</button>
        </div>
      </section>


      <div className="section-title spread"><span>Your answers</span><span className="section-hint">Tap one to review</span></div>
      <section className="card answers-list">
        {g.runs.map((r, i) => {
          const q = qmap.get(r.qid);
          const a = r.answerIndex != null && r.status === 'correct' ? q?.answers[r.answerIndex] : undefined;
          return (
            <button key={i} className="answer-row" onClick={() => navigate(`/review/${g.id}/${i}`)}>
              <span className="ar-num">{i + 1}</span>
              <span className="ar-main">
                <span className="ar-q">{q ? spell(q.question) : 'Question no longer available'}</span>
                <span className="ar-a">{a ? spell(a.canonicalAnswer) : <span className="muted">{r.status === 'expired' ? 'Time up' : r.status === 'revealed' ? 'Revealed' : 'Skipped'}</span>}</span>
              </span>
              {a ? <span className={`tier-chip tf-${a.tier}`}>{TIER_LABELS[a.tier]}{g.config.mode === 'zen' ? '' : ` – ${r.points}`}</span> : <span className="tier-chip miss">0</span>}
            </button>
          );
        })}
      </section>

      <div className="grid3 mt">
        <div className="tile"><div className="v">{s.correct}/{g.runs.length}</div><div className="l">Correct</div></div>
        <div className="tile"><div className="v">{pct(s.accuracy)}</div><div className="l">Accuracy</div></div>
        <div className="tile"><div className="v">{fmtMs(s.avgResponseMs)}</div><div className="l">Avg time</div></div>
      </div>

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

export function ReviewPage({ id, index }: { id: string; index: number }) {
  const { data, qmap } = useApp();
  const g: GameRecord | undefined = data.games.find((x) => x.id === id);
  const [i, setI] = useState(index);
  useEffect(() => setI(index), [index]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  if (!g) return <div className="card mt-lg">Game not found.</div>;
  const run = g.runs[i];
  const q = run && qmap.get(run.qid);
  // Swipe left for the next review, right for the previous one.
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touch.current = (e.target as HTMLElement).closest('input, textarea') ? null : { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - from.x, dy = t.clientY - from.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && i < g.runs.length - 1) navigate(`/review/${g.id}/${i + 1}`, true);
    if (dx > 0 && i > 0) navigate(`/review/${g.id}/${i - 1}`, true);
  };
  return (
    <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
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
