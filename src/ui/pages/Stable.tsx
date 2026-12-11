import React, { useMemo } from 'react';
import { useApp } from '../AppContext.tsx';
import { PageHead } from '../components.tsx';
import { AnimalArt } from '../Animals.tsx';
import { ANIMALS, DARK_HORSE, type RewardId } from '../../engine/scoring.ts';
import { computeAchievements } from '../../engine/achievements.ts';
import { navigate } from '../router.ts';

export function StablePage() {
  const { data, qmap } = useApp();
  const rows = useMemo(() => {
    const ids: RewardId[] = [...ANIMALS.map((a) => a.id), 'darkhorse'];
    return ids.map((id) => {
      const games = data.games.filter((g) => (id === 'darkhorse' ? g.summary.darkHorse : g.summary.animal === id)).sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));
      const daily = games.filter((g) => g.config.mode === 'daily' && g.config.official).length;
      return { id, info: id === 'darkhorse' ? DARK_HORSE : ANIMALS.find((a) => a.id === id)!, total: games.length, daily, practice: games.length - daily, first: games[0]?.finishedAt, firstGame: games[0] };
    });
  }, [data.games]);
  const total = rows.reduce((n, r) => n + r.total, 0);
  const recent = data.games.filter((g) => g.summary.animal || g.summary.darkHorse).sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))[0];
  const ach = useMemo(() => computeAchievements(data.games, qmap), [data.games, qmap]);
  const fmt = (t?: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const dhAnswers = data.games.flatMap((g) => g.runs.filter((r) => r.darkHorse && r.status === 'correct').map((r) => ({ g, r })));

  return (
    <div>
      <PageHead title="The Stable" back={null} />
      <div className="card spread">
        <div>
          <div className="big-score">{total}</div>
          <div className="muted small">animals collected</div>
        </div>
        {recent && (
          <button className="btn ghost" onClick={() => navigate(`/results/${recent.id}`)} style={{ textAlign: 'right' }}>
            <span className="small muted" style={{ display: 'block' }}>Most recent</span>
            {recent.summary.darkHorse ? 'Dark Horse' : ANIMALS.find((a) => a.id === recent.summary.animal)?.name}
          </button>
        )}
      </div>

      <div className="stable-grid mt">
        {rows.map((r) => (
          <div key={r.id} className={`card stable-cell ${r.total ? '' : 'locked'}`} aria-label={`${r.info.name}: ${r.total} collected`}>
            <AnimalArt id={r.id} size={72} title={r.info.name} />
            <div style={{ fontWeight: 700, marginTop: 4 }}>{r.info.name}</div>
            <div className="big-score" style={{ fontSize: '1.5rem' }}>{r.total}</div>
            <div className="tiny muted">{r.daily} daily · {r.practice} practice</div>
            <div className="tiny faint">{r.first ? `First: ${fmt(r.first)}` : r.id === 'darkhorse' ? 'Secret' : `${r.info.min}+ carrots`}</div>
          </div>
        ))}
      </div>

      {dhAnswers.length > 0 && (
        <>
          <div className="section-title">Dark Horse discoveries</div>
          <ul className="list card" style={{ padding: '0 14px' }}>
            {dhAnswers.map(({ g, r }, i) => {
              const q = qmap.get(r.qid);
              const a = q && r.answerIndex != null ? q.answers[r.answerIndex] : undefined;
              return (
                <li key={i}>
                  <strong>{a?.canonicalAnswer ?? r.answerText}</strong>{' '}
                  <span className="pill">{g.config.mode === 'daily' && g.config.official ? 'Daily' : 'Practice'}</span>
                  <div className="small muted">{q?.question}</div>
                  {a?.darkHorseNote && <div className="small">{a.darkHorseNote}</div>}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="section-title">Achievements · {ach.filter((a) => a.unlockedAt).length}/{ach.length}</div>
      <div className="card" style={{ padding: '2px 14px' }}>
        {ach.map((a) => (
          <div key={a.id} className={`ach ${a.unlockedAt ? '' : 'locked'}`}>
            <div className="ach-icon" aria-hidden>{a.icon}</div>
            <div style={{ flex: 1 }}>
              <strong>{a.name}</strong>
              <div className="small muted">{a.description}</div>
              {!a.unlockedAt && a.progress && (
                <div className="bar carrot" style={{ marginTop: 6 }} aria-label={`${a.progress.value} of ${a.progress.target}`}>
                  <div style={{ width: `${(a.progress.value / a.progress.target) * 100}%` }} />
                </div>
              )}
            </div>
            <div className="tiny muted nowrap">{a.unlockedAt ? fmt(a.unlockedAt) : 'Locked'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
