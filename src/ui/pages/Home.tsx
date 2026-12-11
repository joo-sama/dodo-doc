import React, { useEffect, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { AnimalArt } from '../Animals.tsx';
import { CarrotCount, DISCLAIMER, useToast } from '../components.tsx';
import { formatDateKey } from '../../engine/dates.ts';
import { generalStats } from '../../engine/stats.ts';
import { computeAchievements } from '../../engine/achievements.ts';
import { ANIMALS, animalInfo } from '../../engine/scoring.ts';
import { categoriesOf } from '../../engine/selection.ts';
import { msUntilMidnight } from '../../engine/dates.ts';
import { TierSquares, article } from '../GameBits.tsx';
import { APP } from '../../config.ts';
import { launchDaily, launchUnlimited, launchSurvival, launchZen, launchRevision, openZen, type LaunchResult } from '../launch.ts';
import { MODE_LABELS } from '../../engine/game.ts';
import { AviaryScene } from '../aviary/AviaryScene.tsx';
import { VetVisit } from '../aviary/VetVisit.tsx';
import { sickBirdFor } from '../../engine/aviary.ts';
import type { AnimalId } from '../../engine/scoring.ts';
import { useOnline } from '../../online/OnlineContext.tsx';

export function useStart() {
  const api = useApp();
  const toast = useToast();
  return (fn: (a: typeof api) => LaunchResult, zen = false) => {
    if (api.activeGame && api.activeGame.phase !== 'done') {
      if (api.activeGame.config.official) {
        toast('Finish your official daily first. It is already under way.');
        navigate('/game');
        return;
      }
      if (!window.confirm('You have a game in progress. Abandon it and start a new one?')) return;
    }
    const r = fn(api);
    if (!r.ok) {
      toast(r.message);
      return;
    }
    if (zen) api.setActiveGame(openZen(r.game));
    navigate('/game');
  };
}

export function HomePage() {
  const api = useApp();
  const { today, data, officialDaily, activeGame, qmap, ready, settings } = api;
  const start = useStart();
  const online = useOnline();
  const done = officialDaily(today);
  const posted = online.submissions[today];
  const stats = generalStats(data.games, today);
  const birds = data.games.filter((g) => g.summary.animal).length;
  const ach = computeAchievements(data.games, qmap, data.meta.aviary).filter((a) => a.unlockedAt).sort((a, b) => b.unlockedAt! - a.unlockedAt!)[0];
  const resumable = activeGame && activeGame.phase !== 'done';
  const dailyInProgress = resumable && activeGame!.config.official && activeGame!.config.date === today;
  const [dailyIds, setDailyIds] = useState<string[]>([]);
  const [vetOpen, setVetOpen] = useState(false);
  const [celebrate, setCelebrate] = useState<{ id: AnimalId; n: number } | null>(null);
  const { updateAviary } = api;
  useEffect(() => {
    if (ready) setDailyIds(api.ensureDailySet(today));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, today, data.dailySets[today]?.join()]);
  const themes = categoriesOf(dailyIds, qmap);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const left = msUntilMidnight(now, settings.timezone);
  const hms = [left / 3600000, (left / 60000) % 60, (left / 1000) % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':');
  const counts = new Map<string, number>();
  for (const g of data.games) {
    if (g.summary.animal) counts.set(g.summary.animal, (counts.get(g.summary.animal) ?? 0) + 1);
  }

  const owned = ANIMALS.map((a) => a.id).filter((id) => counts.get(id)) as AnimalId[];
  const sick = sickBirdFor(today, owned);
  const curedToday = (data.meta.aviary?.cured ?? []).includes(today);
  const sickNow = !!sick && !curedToday;
  const reduced = settings.reducedMotion === 'on' || (settings.reducedMotion === 'system' && typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  return (
    <div>
      <header className="topbar">
        <div className="brand">
          <AnimalArt id="dodo" size={40} title="" />
          <div>
            <div className="brand-name">{APP.name}</div>
            <div className="brand-date">{APP.tagline}</div>
          </div>
        </div>
        <div className="row" style={{ gap: 2 }}>
          <span className="pill carrot" title="Current daily streak" aria-label={`Daily streak ${stats.currentStreak}`}>
            <Icon name="flame" size={14} /> {stats.currentStreak}
          </span>
          <button className="icon-btn" onClick={() => navigate('/account')} aria-label={online.status === 'in' ? 'Account' : 'Log in'} title={online.status === 'in' ? online.displayName || 'Account' : 'Log in'}>
            <Icon name="user" />
          </button>
          <button className="icon-btn" onClick={() => navigate('/settings')} aria-label="Settings">
            <Icon name="settings" />
          </button>
        </div>
      </header>

      {resumable && !dailyInProgress && (
        <button className="card card-link tight spread" style={{ marginBottom: 12, borderColor: 'var(--carrot)' }} onClick={() => navigate('/game')}>
          <span>
            <strong>Resume {activeGame!.config.label ?? MODE_LABELS[activeGame!.config.mode]}</strong>
            <span className="small muted" style={{ display: 'block' }}>Question {activeGame!.index + 1} of {activeGame!.runs.length}</span>
          </span>
          <Icon name="play" />
        </button>
      )}

      <section className="card hero" aria-labelledby="daily-h">
        <div className="spread hero-kicker">
          <span>{formatDateKey(today, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          <span>Next in {hms}</span>
        </div>
        <h2 id="daily-h" style={{ margin: '6px 0 8px' }}>Today’s challenge</h2>
        {themes.length > 0 && (
          <div className="theme-chips on-hero" aria-label="Today's categories">
            {themes.map((c) => <span key={c} className="theme-chip">{c}</span>)}
          </div>
        )}
        {done ? (
          <>
            <div className="row" style={{ margin: '12px 0 10px' }}>
              {done.summary.animal ? <AnimalArt id={done.summary.animal} size={64} /> : <span className="no-bird"><AnimalArt id="chicken" size={64} title="" /></span>}
              <div>
                <div style={{ fontFamily: 'var(--serif)', fontSize: '1.8rem', fontWeight: 700 }}>{done.summary.total}<span style={{ fontSize: '1rem', opacity: 0.7 }}> seeds</span></div>
                <div className="small" style={{ opacity: 0.85 }}>{done.summary.animal ? `You raised ${article(animalInfo(done.summary.animal).name)}` : 'No bird today'}{done.summary.darkHorse ? ', plus a rare answer ✦' : ''}</div>
              </div>
            </div>
            <TierSquares game={done} qmap={qmap} big />
            {online.status === 'in' && (
              <div className="small" style={{ opacity: 0.85, marginTop: 8 }}>
                {posted?.state === 'posted' ? `✓ On the friends leaderboard${posted.rejected ? ` (${posted.rejected} answer${posted.rejected === 1 ? '' : 's'} not accepted by the server)` : ''}` : posted?.state === 'refused' ? `Not on the leaderboard: ${posted.message}` : 'Posting to the friends leaderboard…'}
              </div>
            )}
            <div className="row mt">
              <button className="btn on-hero" onClick={() => navigate(`/results/${done.id}`)}>See answers</button>
              <button className="btn on-hero-ghost" onClick={() => start((a) => launchDaily(a))}>Replay as practice</button>
            </div>
          </>
        ) : (
          <>
            <p style={{ margin: '10px 0 14px', opacity: 0.85 }}>7 questions · 30 seconds each · rare answers earn the most</p>
            <button className="btn on-hero block" onClick={() => (dailyInProgress ? navigate('/game') : start((a) => launchDaily(a)))}>
              <Icon name="play" size={18} /> {dailyInProgress ? 'Continue today’s challenge' : 'Play'}
            </button>
          </>
        )}
      </section>

      <button className="card card-link tight row mt" style={{ display: 'flex' }} onClick={() => navigate(online.status === 'in' ? '/friends' : '/account')}>
        <span className="mode-icon" style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'var(--surface-2)', color: 'var(--green)', flex: 'none' }}><Icon name="users" /></span>
        <span style={{ flex: 1 }}>
          <strong>{online.status === 'in' ? 'Friends leaderboard' : 'Play with friends'}</strong>
          <span className="small muted" style={{ display: 'block' }}>
            {online.status === 'in' ? 'See how your group did today' : 'Log in to save your streak and join a friends leaderboard. Optional and free.'}
          </span>
        </span>
        <Icon name="play" size={18} />
      </button>

      <section className="card aviary-card mt" aria-labelledby="aviary-h">
        <div className="spread">
          <strong id="aviary-h">Your aviary</strong>
          <button className="link-btn small" onClick={() => navigate('/aviary')}>{birds} bird{birds === 1 ? '' : 's'} earned →</button>
        </div>
        <div className="aviary-frame">
          <AviaryScene
            owned={owned}
            sick={sickNow ? sick : null}
            onSickTap={() => setVetOpen(true)}
            onFed={() => updateAviary((a) => ({ fed: a.fed + 1 }))}
            celebrate={celebrate}
            reducedMotion={reduced}
          />
          {!owned.length && <div className="aviary-empty">Empty for now. Score 30 seeds in a game to earn your first chicken.</div>}
        </div>
        {sickNow && sick ? (
          <div className="vet-banner">
            <span>🤒 Your {animalInfo(sick).name.toLowerCase()} is feeling unwell.</span>
            <button className="btn sm primary" onClick={() => setVetOpen(true)}>Call the vet</button>
          </div>
        ) : sick && curedToday ? (
          <div className="small muted aviary-tip">💚 Your {animalInfo(sick).name.toLowerCase()} is feeling better. Tap the grass to scatter seeds.</div>
        ) : owned.length ? (
          <div className="small muted aviary-tip">Tap the grass to scatter seeds.</div>
        ) : null}
      </section>
      {vetOpen && sick && (
        <VetVisit bird={sick} open onClose={() => setVetOpen(false)} onCured={() => setCelebrate({ id: sick, n: Date.now() })} />
      )}

      <div className="section-title">More ways to play</div>
      <div className="mode-grid">
        <button className="card card-link mode-card featured" onClick={() => start(launchUnlimited)}>
          <span className="mode-icon"><Icon name="infinity" /></span>
          <span style={{ flex: 1 }}>
            <strong>Unlimited Play</strong>
            <span className="small muted" style={{ display: 'block' }}>Fresh 7-question games, as many as you like</span>
          </span>
          <Icon name="play" />
        </button>
        <ModeCard icon="target" title="Specialty" sub="Deep-dive by specialty or category" onClick={() => navigate('/specialty')} />
        <ModeCard icon="refresh" title="Revision" sub="Missed and due questions" onClick={() => start((a) => launchRevision(a))} />
        <ModeCard icon="leaf" title="Zen" sub="Untimed, hints, learn freely" onClick={() => start((a) => launchZen(a), true)} />
        <ModeCard icon="heart" title="Survival" sub="Three lives. How far can you go?" onClick={() => start(launchSurvival)} />
        <ModeCard icon="calendar" title="Archive" sub="Every past daily, free" onClick={() => navigate('/archive')} />
        <ModeCard icon="puzzle" title="Mini-games" sub="Stitch, Odds, Triads and more" onClick={() => navigate('/mini')} />
      </div>

      <div className="section-title">Progress</div>
      <div className="stat-tiles">
        <div className="tile"><div className="v">{stats.currentStreak}</div><div className="l">Streak</div></div>
        <div className="tile"><div className="v">{stats.bestGameScore}</div><div className="l">Best</div></div>
        <div className="tile"><div className="v">{birds}</div><div className="l">Birds</div></div>
        <div className="tile"><div className="v"><CarrotCount n={stats.carrots} label={false} /></div><div className="l">Seeds</div></div>
      </div>
      {ach && (
        <button className="card card-link tight row mt" onClick={() => navigate('/aviary')}>
          <span style={{ fontSize: '1.4rem' }} aria-hidden>{ach.icon}</span>
          <span style={{ flex: 1 }}>
            <span className="small muted" style={{ display: 'block' }}>Latest achievement</span>
            <strong>{ach.name}</strong>
          </span>
        </button>
      )}
      <p className="disclaimer">{DISCLAIMER}</p>
    </div>
  );
}

function ModeCard({ icon, title, sub, onClick }: { icon: string; title: string; sub: string; onClick: () => void }) {
  return (
    <button className="card card-link mode-card" onClick={onClick}>
      <span className="mode-icon"><Icon name={icon} size={20} /></span>
      <strong>{title}</strong>
      <span className="small muted">{sub}</span>
    </button>
  );
}

export function PlayPage() {
  const start = useStart();
  return (
    <div>
      <h1>Play</h1>
      <div className="stack">
        {[
          { icon: 'calendar', t: 'Daily Challenge', s: 'Seven questions, thirty seconds each, a new set every day.', go: () => start((a) => launchDaily(a)) },
          { icon: 'infinity', t: 'Unlimited Play', s: 'Standard games with randomised questions, avoiding ones you saw recently.', go: () => start(launchUnlimited) },
          { icon: 'target', t: 'Specialty Challenge', s: 'Choose specialties or categories, length (5–30), difficulty and timer.', go: () => navigate('/specialty') },
          { icon: 'refresh', t: 'Revision', s: 'Spaced repetition of missed, skipped, bookmarked and basic-answer questions.', go: () => start((a) => launchRevision(a)) },
          { icon: 'leaf', t: 'Zen Mode', s: 'No timer, unlimited attempts, hints and reveal. For learning, not scoring.', go: () => start((a) => launchZen(a), true) },
          { icon: 'heart', t: 'Survival', s: 'Lose a life for each skip or timeout. How far can you go?', go: () => start(launchSurvival) },
          { icon: 'calendar', t: 'Archive', s: 'Replay or review any past daily challenge.', go: () => navigate('/archive') },
          { icon: 'puzzle', t: 'Mini-games', s: 'Stitch, Odds, Clinical Triads, Connections and Clinical Detective.', go: () => navigate('/mini') },
        ].map((m) => (
          <button key={m.t} className="card card-link row" onClick={m.go}>
            <span className="mode-icon" style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'var(--surface-2)', color: 'var(--green)', flex: 'none' }}><Icon name={m.icon} /></span>
            <span style={{ flex: 1 }}>
              <strong>{m.t}</strong>
              <span className="small muted" style={{ display: 'block' }}>{m.s}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
