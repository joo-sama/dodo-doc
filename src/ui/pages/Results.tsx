import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { AnimalArt } from '../Animals.tsx';
import { CarrotCount, PageHead, TierBadge, fmtMs, pct, useSpell, useToast } from '../components.tsx';
import { animalInfo, DARK_HORSE } from '../../engine/scoring.ts';
import { generalStats } from '../../engine/stats.ts';
import { MODE_LABELS, type GameRecord } from '../../engine/game.ts';
import { FeedbackView } from '../Feedback.tsx';
import { Icon } from '../Icons.tsx';
import { play } from '../sound.ts';
import { launchDaily, launchPractice, launchUnlimited, launchSpecialty } from '../launch.ts';
import { useStart } from './Home.tsx';
import { APP } from '../../config.ts';
import type { Difficulty } from '../../engine/types.ts';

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
  const best = s.bestQid ? g.runs.find((r) => r.qid === s.bestQid) : undefined;
  const bestAns = best && best.answerIndex != null ? qmap.get(best.qid)?.answers[best.answerIndex] : undefined;

  const shareText = () => {
    const squares = g.runs.map((r) => (r.points >= 100 ? '🟧' : r.points >= 75 ? '🟪' : r.points >= 50 ? '🟦' : r.points >= 25 ? '🟩' : r.points > 0 ? '⬜' : '⬛')).join('');
    const head = g.config.mode === 'daily' ? `${APP.name} · ${g.config.date}` : `${APP.name} · ${g.config.label ?? MODE_LABELS[g.config.mode]}`;
    const a = animal ? ` · ${animal.name}` : '';
    const dh = s.darkHorse ? ' · Dark Horse 🐎' : '';
    return `${head}\n${s.total}/${s.max} 🥕${a}${dh}\n${squares}`;
  };

  const again = () => {
    const m = g.config.mode;
    if (m === 'daily' || m === 'archive') start((a) => launchDaily(a, g.config.date));
    else if (m === 'specialty')
      start((a) => launchSpecialty(a, { specialties: g.config.specialties ?? [], count: g.runs.length, difficulty: (g.config.difficulty as Difficulty | 'Mixed') ?? 'Mixed', timeLimit: g.config.timeLimit, explanations: g.config.explanations }, true));
    else start(launchUnlimited);
  };

  return (
    <div>
      <PageHead title={g.config.label ?? MODE_LABELS[g.config.mode]} back="/" />
      <section className="card animal-reveal" aria-live="polite">
        {animal ? (
          <>
            <div className={fresh ? 'anim-pop' : ''}><AnimalArt id={animal.id} size={150} title={animal.name} /></div>
            <h2 style={{ marginTop: 10, marginBottom: 2 }} className={fresh ? 'anim-fade' : ''}>{animal.name}</h2>
            <p className="muted small" style={{ margin: 0 }}>{animal.message}</p>
          </>
        ) : isSurvival ? (
          <><div style={{ fontSize: 48 }} aria-hidden>♥</div><h2>Survival over</h2><p className="muted small">You answered {s.correct} question{s.correct === 1 ? '' : 's'} correctly.</p></>
        ) : g.config.mode === 'zen' ? (
          <><AnimalArt id="horse" size={110} /><h2>Zen session complete</h2><p className="muted small">Zen games are for learning and don't award animals.</p></>
        ) : (
          <><div style={{ opacity: 0.35 }}><AnimalArt id="mule" size={110} /></div><h2>No animal this time</h2><p className="muted small">Reach 30 carrots for a mule. Every expert started here.</p></>
        )}
        <div className="mt">
          <span className="big-score">{s.total}</span>
          <span className="muted"> / {isSurvival ? '∞' : s.max} carrots</span>
        </div>
        {!isStandard && !isSurvival && g.config.mode !== 'zen' && (
          <div className="small muted">Normalised to the 700 scale: <strong>{s.normalized}</strong> / 700</div>
        )}
        {isPB && <div className="pill carrot mt">New personal best!</div>}
        {g.config.mode === 'daily' && g.config.official && <div className="small muted mt">Daily streak: {stats.currentStreak} 🔥</div>}
        {g.config.mode === 'daily' && !g.config.official && <div className="small muted mt">Practice replay: your official score is unchanged.</div>}
      </section>

      {s.darkHorse && (
        <section className={`card mt row ${fresh ? 'anim-pop' : ''}`} style={{ background: '#1f2433', color: '#f3ead7', borderColor: '#d9a24a' }}>
          <AnimalArt id="darkhorse" size={72} className="anim-glow" title="Dark Horse" />
          <div>
            <div style={{ fontFamily: 'var(--serif)', fontWeight: 700, fontSize: '1.2rem', color: '#e8b968' }}>Dark Horse unlocked</div>
            <div className="small" style={{ color: '#e6dccb' }}>{DARK_HORSE.message}{!(g.config.mode === 'daily' && g.config.official) && ' (practice discovery)'}</div>
          </div>
        </section>
      )}

      <div className="grid3 mt">
        <div className="tile"><div className="v">{s.correct}/{g.runs.length}</div><div className="l">Correct</div></div>
        <div className="tile"><div className="v">{pct(s.accuracy)}</div><div className="l">Accuracy</div></div>
        <div className="tile"><div className="v">{fmtMs(s.avgResponseMs)}</div><div className="l">Avg time</div></div>
      </div>
      {bestAns && (
        <div className="card flat tight mt spread">
          <span><span className="small muted" style={{ display: 'block' }}>Best answer</span><strong>{spell(bestAns.canonicalAnswer)}</strong></span>
          <span className="row"><TierBadge tier={bestAns.tier} /><CarrotCount n={best!.points} /></span>
        </div>
      )}

      <section className="card mt" style={{ padding: '6px 10px' }}>
        <table className="summary-table">
          <thead><tr><th>#</th><th>Specialty</th><th>Answer</th><th style={{ textAlign: 'right' }}>🥕</th></tr></thead>
          <tbody>
            {g.runs.map((r, i) => {
              const q = qmap.get(r.qid);
              const a = r.answerIndex != null ? q?.answers[r.answerIndex] : undefined;
              return (
                <tr key={i} className="clickable" tabIndex={0} onClick={() => navigate(`/review/${g.id}/${i}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/review/${g.id}/${i}`)}>
                  <td>{i + 1}</td>
                  <td className="small">{q?.subspecialty ?? '?'}</td>
                  <td className="small">{a ? spell(a.canonicalAnswer) : <span className="muted">{r.status === 'expired' ? 'Time up' : r.status === 'revealed' ? 'Revealed' : 'Skipped'}</span>}{r.darkHorse && ' 🐎'}</td>
                  <td className="num">{r.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="spread small" style={{ padding: '10px 6px' }}><span className="muted">Tap a row to review</span><strong>Total {s.total}/{s.max}</strong></div>
      </section>

      <div className="stack mt">
        <button className="btn primary block" onClick={again}><Icon name="play" size={18} /> Play again</button>
        <div className="grid2">
          <button className="btn" onClick={() => navigate(`/review/${g.id}/0`)}>Review all answers</button>
          <button className="btn" disabled={!missed.length} onClick={() => start((a) => launchPractice(a, missed, 'Missed questions'))}>Practise missed</button>
          <button className="btn" onClick={() => navigate('/stable')}>The Stable</button>
          <button className="btn" onClick={() => navigate('/')}>Home</button>
        </div>
        <button
          className="btn ghost"
          onClick={async () => {
            const t = shareText();
            try {
              await navigator.clipboard.writeText(t);
              toast('Summary copied (no questions or answers)');
            } catch {
              window.prompt('Copy your summary:', t);
            }
          }}
        >
          <Icon name="share" size={18} /> Copy results summary
        </button>
      </div>
    </div>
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
