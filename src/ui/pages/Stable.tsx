import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { PageHead, useToast } from '../components.tsx';
import { Icon } from '../Icons.tsx';
import { Section } from './Home.tsx';
import { SettingsBody } from './Settings.tsx';
import { useAccountActions } from './Account.tsx';
import { useOnline } from '../../online/OnlineContext.tsx';
import { generalStats } from '../../engine/stats.ts';
import { formatDateKey } from '../../engine/dates.ts';
import { APP } from '../../config.ts';
import { AnimalArt } from '../Animals.tsx';
import { ANIMALS, animalInfo } from '../../engine/scoring.ts';
import { computeAchievements } from '../../engine/achievements.ts';
import { navigate } from '../router.ts';
import { countsForAviary } from '../../engine/aviary.ts';

/** My aviary: your stats, every bird you've raised, recent days, and profile & settings. */
export function StablePage({ focus }: { focus?: string }) {
  const { data, qmap, today } = useApp();
  const online = useOnline();
  const acts = useAccountActions();
  const toast = useToast();
  const rows = useMemo(() => {
    const ids = ANIMALS.map((a) => a.id);
    return ids.map((id) => {
      const games = data.games.filter((g) => countsForAviary(g) && g.summary.animal === id).sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));
      return { id, info: ANIMALS.find((a) => a.id === id)!, total: games.length, first: games[0]?.finishedAt, firstGame: games[0] };
    });
  }, [data.games]);
  const ach = useMemo(() => computeAchievements(data.games, qmap, data.meta.aviary), [data.games, qmap, data.meta.aviary]);
  const fmt = (t?: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const dhAnswers = data.games.flatMap((g) => g.runs.filter((r) => r.darkHorse && r.status === 'correct').map((r) => ({ g, r })));

  // Stats from the daily challenge played on the day.
  const dailies = data.games.filter((g) => g.config.mode === 'daily' && g.config.official);
  const days = dailies.length;
  const avg = days ? Math.round(dailies.reduce((n, g) => n + g.summary.total, 0) / days) : 0;
  const best = dailies.reduce((m, g) => Math.max(m, g.summary.total), 0);
  const birds = dailies.filter((g) => g.summary.animal).length;
  const moas = dailies.filter((g) => g.summary.darkHorse).length;
  const rare = dailies.reduce((n, g) => n + g.runs.filter((r) => r.darkHorse && r.status === 'correct').length, 0);
  const professor = dailies.reduce((n, g) => n + g.runs.filter((r) => r.status === 'correct' && r.tier === 'Professor').length, 0);
  const st = generalStats(data.games, today);
  const recentDays = [...dailies].sort((x, y) => ((y.config.date ?? '') < (x.config.date ?? '') ? -1 : 1)).slice(0, 6);

  const [name, setName] = useState(online.displayName);
  useEffect(() => setName(online.displayName), [online.displayName]);
  useEffect(() => {
    if (focus === 'settings') document.getElementById('lp-sec-4')?.scrollIntoView({ block: 'start' });
  }, [focus]);
  const invite = async () => {
    const url = `${location.origin}${location.pathname}`;
    const text = `Play ${APP.name} with me: a free daily medical trivia game.`;
    try {
      if (navigator.share) await navigator.share({ title: APP.name, text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copied'); }
    } catch { /* cancelled */ }
  };

  return (
    <div>
      <PageHead title="My aviary" />

      <Section n={1} title="Your numbers" right={`${st.currentStreak}-day streak`}>
        <div className="stat-grid card">
          <Stat label="Days played" v={days} />
          <Stat label="Average" v={avg} />
          <Stat label="Best" v={best} />
          <Stat label="Birds" v={birds + moas} />
          <Stat label="Rare answers" v={rare} />
          <Stat label="Professor answers" v={professor} />
          <Stat label="Best streak" v={st.longestStreak} />
        </div>
        <p className="small muted" style={{ marginTop: 6 }}>From the daily challenge, played on the day.</p>
      </Section>

      <Section n={2} title="Bird register">
        <div className="stable-grid">
          {rows.map((r) => (
            <div key={r.id} className={`card stable-cell ${r.total ? '' : 'locked'}`} aria-label={`${r.info.name}: ${r.total} collected`}>
              <AnimalArt id={r.id} size={72} title={r.info.name} />
              <div style={{ fontWeight: 700, marginTop: 4 }}>{r.info.name}</div>
              <div className="big-score" style={{ fontSize: '1.5rem' }}>{r.total}</div>
              <div className="tiny faint">{r.first ? `First: ${fmt(r.first)}` : `${r.info.min}+ seeds`}</div>
            </div>
          ))}
        </div>

        <div className="card rare-tile mt-sm">
          <AnimalArt id="moa" size={64} title="Moa" />
          <div style={{ flex: 1 }}>
            <strong>Moa</strong>
            <div className="small muted">Give a one-in-a-million answer in the daily challenge.</div>
          </div>
          <span className="big-score" style={{ fontSize: '1.5rem' }}>{moas}</span>
        </div>
        {dhAnswers.length > 0 && (
          <details className="card mt-sm">
            <summary><strong>Rare answers you’ve found</strong></summary>
            <ul className="list" style={{ padding: 0 }}>
              {dhAnswers.map(({ g, r }, i) => {
                const q = qmap.get(r.qid);
                const a = q && r.answerIndex != null ? q.answers[r.answerIndex] : undefined;
                return (
                  <li key={i}>
                    <strong>{a?.canonicalAnswer ?? r.answerText}</strong>{' '}
                    <span className="pill">{g.config.official ? 'Daily' : 'Practice'}</span>
                    <div className="small muted">{q?.question}</div>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
        <details className="card mt-sm">
          <summary><strong>Achievements · {ach.filter((a) => a.unlockedAt).length}/{ach.length}</strong></summary>
          <div style={{ padding: '2px 0' }}>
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
        </details>
      </Section>

      <Section n={3} title="Recent days" right={recentDays.length ? `Last ${recentDays.length}` : undefined}>
        {recentDays.length ? (
          <div className="recent-days">
            {recentDays.map((g) => (
              <button key={g.id} className="card card-link recent-day" onClick={() => navigate(`/results/${g.id}`)}>
                <span className="tiny muted">{formatDateKey(g.config.date!, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                {g.summary.animal ? <AnimalArt id={g.summary.animal} size={56} /> : <span className="no-bird"><AnimalArt id="chicken" size={56} title="" /></span>}
                <span className="pill">{g.summary.total} · {g.summary.animal ? animalInfo(g.summary.animal).name : 'No bird'}</span>
              </button>
            ))}
          </div>
        ) : <div className="card small muted">Your daily results will show up here.</div>}
      </Section>

      <Section n={4} title="Profile & settings">
        <div className="card stack">
          {online.status === 'in' ? (
            <>
              <label className="field"><span>Display name</span>
                <div className="row">
                  <input className="input" style={{ flex: 1 }} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
                  <button className="btn primary" disabled={!name.trim() || name.trim() === online.displayName} onClick={() => online.rename(name).then(() => toast('Name updated')).catch((e) => toast(e.message))}>Save</button>
                </div>
              </label>
              <p className="small muted" style={{ margin: 0 }}>Shown to friends on the leaderboard. Signed in as {online.user?.email}.</p>
            </>
          ) : (
            <>
              <p className="small" style={{ margin: 0 }}>You’re playing as a guest, so progress is saved on this device only.</p>
              <button className="btn primary block" onClick={() => navigate('/account')}>Log in or create a free account</button>
            </>
          )}
        </div>
        <div className="mt"><SettingsBody /></div>
        <div className="card stack mt">
          <button className="btn primary block" onClick={invite}><Icon name="share" size={18} /> Invite friends</button>
          {online.status === 'in' && (
            <>
              <button className="btn block" onClick={acts.logOut}>Log out</button>
              <button className="link-btn danger-text" style={{ alignSelf: 'flex-start' }} onClick={acts.deleteAccount}>Delete account</button>
            </>
          )}
        </div>
        <p className="center mt"><button className="link-btn" onClick={() => navigate('/')}>← Back to Dodo Doc</button></p>
      </Section>
    </div>
  );
}

function Stat({ label, v }: { label: string; v: number }) {
  return (
    <div className="stat">
      <div className="stat-l">{label}</div>
      <div className="stat-v">{v}</div>
    </div>
  );
}
