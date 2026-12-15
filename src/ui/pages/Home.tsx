import { animalForScore } from '../../engine/scoring.ts';
import { SendFeedback } from '../SendFeedback.tsx';
import React, { useEffect, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { AnimalArt, AppLogo } from '../Animals.tsx';
import { ABOUT, DISCLAIMER, Modal, useToast } from '../components.tsx';
import { formatDateKey } from '../../engine/dates.ts';
import { generalStats } from '../../engine/stats.ts';
import { categoriesOf } from '../../engine/selection.ts';
import { msUntilMidnight } from '../../engine/dates.ts';
import { APP } from '../../config.ts';
import { launchDaily, type LaunchResult } from '../launch.ts';
import { useShare } from '../share.ts';
import { DayList, DotList, pastDays } from './Archive.tsx';
import { MODE_LABELS } from '../../engine/game.ts';
import { AviaryFields } from '../aviary/AviaryFields.tsx';
import { countsForAviary } from '../../engine/aviary.ts';
import type { AnimalId } from '../../engine/scoring.ts';
import { useOnline, type BoardRow, type Group } from '../../online/OnlineContext.tsx';
import { useAccountActions } from './Account.tsx';

export function useStart() {
  const api = useApp();
  const toast = useToast();
  return (fn: (a: typeof api) => LaunchResult) => {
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
    navigate('/game');
  };
}

/** Start a day's challenge once the server's questions for it are in, so everyone plays the same set. */
export function useStartDay() {
  const start = useStart();
  const online = useOnline();
  const toast = useToast();
  const [opening, setOpening] = useState<string | null>(null);
  const startDay = async (date: string) => {
    if (opening) return;
    setOpening(date);
    const ok = await online.dailySetReady(date);
    setOpening(null);
    if (!ok) {
      toast('Couldn’t load the day’s questions. Check your connection and try again.');
      return;
    }
    start((a) => launchDaily(a, date));
  };
  return { startDay, opening };
}

export function HomePage() {
  const api = useApp();
  const { today, data, officialDaily, activeGame, qmap, ready, settings } = api;
  const start = useStart();
  const online = useOnline();
  const acts = useAccountActions();
  const done = officialDaily(today);
  const stats = generalStats(data.games, today);
  const birds = data.games.filter(countsForAviary).length;
  const resumable = activeGame && activeGame.phase !== 'done';
  const dailyInProgress = resumable && activeGame!.config.official && activeGame!.config.date === today;
  const [dailyIds, setDailyIds] = useState<string[]>([]);
  const { startDay, opening: openingDay } = useStartDay();
  const opening = openingDay === today;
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
  // Every daily bird lives in the aviary, oldest first.
  const flock = data.games
    .filter(countsForAviary)
    .sort((a, b) => (a.config.date ?? '').localeCompare(b.config.date ?? ''))
    .map((g) => ({ key: g.id, id: g.summary.animal as AnimalId }));
  const reduced = settings.reducedMotion === 'on' || (settings.reducedMotion === 'system' && typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  const name = online.status === 'in' ? online.displayName || 'Player' : 'Guest';
  const recentDays = pastDays(today, 4);
  const allPast = pastDays(today).length;
  const { share, latestBird } = useShare();
  const shareAviary = () => share(latestBird());
  const [howTo, setHowTo] = useState(false);
  const showHowTo = () => setHowTo(true);

  return (
    <div className="landing">
      <header className="card lp-head">
        <div className="spread">
          <div className="brand">
            <AppLogo size={44} />
            <div>
              <div className="brand-name">{APP.name}</div>
              <div className="brand-date">{APP.tagline}</div>
            </div>
          </div>
          <div className="row" style={{ gap: 2 }}>
            <button className="icon-btn" onClick={() => navigate('/settings')} aria-label="Settings">
              <Icon name="settings" />
            </button>
          </div>
        </div>
        <div className="lp-strip">
          <span>{online.status === 'in' ? name : <button className="link-btn" onClick={() => navigate('/account')}>Guest</button>}</span>
          <span>{formatDateKey(today, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        </div>
      </header>

      {resumable && !dailyInProgress && (
        <button className="card card-link tight spread" style={{ marginTop: 12, borderColor: 'var(--carrot)', display: 'flex' }} onClick={() => navigate('/game')}>
          <span>
            <strong>Resume {activeGame!.config.label ?? MODE_LABELS[activeGame!.config.mode]}</strong>
            <span className="small muted" style={{ display: 'block' }}>Question {activeGame!.index + 1} of {activeGame!.runs.length}</span>
          </span>
          <Icon name="play" />
        </button>
      )}

      <section className="lp-sec lp-today" aria-labelledby="today-h">
        <div className="card hero">
          <div className="hero-head">
            <h2 id="today-h">Today’s challenge</h2>
            <span className="hero-timer"><Icon name="clock" size={14} /> {done ? 'Next in' : 'Ends in'} {hms}</span>
          </div>
          <p className="hero-cats" aria-label="Today's categories">{themes.length > 0 && <DotList items={themes} />}</p>
          {done ? (
            <button className="btn on-hero block hero-play" onClick={() => navigate(`/results/${done.id}`)}>Results</button>
          ) : (
            <button
              className="btn on-hero block hero-play"
              disabled={opening}
              onClick={async () => {
                if (dailyInProgress) return navigate('/game');
                // Everyone gets the server's questions: wait for them before starting.
                await startDay(today);
              }}
            >
              {dailyInProgress ? 'Continue' : opening ? 'Loading…' : 'Play'}
            </button>
          )}
        </div>
      </section>

      {flock.length === 0 ? (
        <section className="card aviary-slim mt" aria-labelledby="aviary-h">
          <div className="spread">
            <strong id="aviary-h">Your aviary</strong>
            <span className="pill carrot" title="Current daily streak"><Icon name="flame" size={14} /> {stats.currentStreak}-day streak</span>
          </div>
          <p className="small muted">Play today’s challenge to raise your first bird.</p>
        </section>
      ) : (
        <section className="card aviary-card mt" aria-labelledby="aviary-h">
        <div className="spread">
          <strong id="aviary-h">Your aviary</strong>
          <span className="pill carrot" title="Current daily streak"><Icon name="flame" size={14} /> {stats.currentStreak}-day streak</span>
        </div>
        <AviaryFields
          birds={flock}
          onFed={() => updateAviary((a) => ({ fed: a.fed + 1 }))}
          reducedMotion={reduced}
          empty={<div className="aviary-empty">No birds yet</div>}
        />
        <div className="lp-aviary-foot">
          <span>{flock.length ? 'Tap the grass to feed' : ''}</span>
          <button className="link-btn" onClick={shareAviary}>Share <Icon name="share" size={14} /></button>
        </div>
      </section>
      )}


      <Section n={3} title="More ways to play">
        <div className="mode-grid">
          <button className="card card-link mode-card featured" onClick={() => navigate('/mini')}>
            <span style={{ flex: 1 }}>
              <strong>Mini-games</strong>
              <span className="small muted" style={{ display: 'block' }}>3 rounds, 1 seed per round</span>
            </span>
            <span className="btn sm">Play</span>
          </button>
        </div>
      </Section>

      <Section n={4} title="Past days">
        <DayList dates={recentDays} />
        {allPast > recentDays.length && <button className="btn block mt" onClick={() => navigate('/archive')}><Icon name="calendar" size={16} /> All past days</button>}
      </Section>

      <footer className="lp-foot">
        <p className="lp-foot-who">{online.status === 'in' ? <>Signed in as <strong>{name}</strong></> : 'Playing as a guest. Progress stays on this device.'}</p>
        <div className="lp-foot-links">
          {online.status !== 'in' && <button className="link-btn" onClick={() => navigate('/account')}>Log in or sign up</button>}
          <button className="link-btn" onClick={showHowTo}>How to play</button>
          <SendFeedback />
        </div>
        {online.status === 'in' && <div className="lp-foot-links"><button className="link-btn" onClick={acts.logOut}>Log out</button></div>}
        <p className="disclaimer">{DISCLAIMER}</p>
        <p className="disclaimer"><strong>About.</strong> {ABOUT}</p>
        <p className="disclaimer lp-credit">
          Built by<br />
          {APP.authorUrl ? <a href={APP.authorUrl} target="_blank" rel="noopener noreferrer">{APP.author}</a> : <span className="lp-credit-name">{APP.author}</span>}
        </p>
      </footer>
      <Modal open={howTo} onClose={() => setHowTo(false)} title="How to play">
        <ol className="small how-to">
          <li>Each day there are 7 cues, such as “a cause of clubbing”. You get 30 seconds for each.</li>
          <li>Type any correct answer. Common answers earn a few seeds; rarer answers earn more (up to 100).</li>
          <li>Your total decides the bird you raise that day: chicken (30+), duck (120+), goose (210+), swan (330+) or, on an exceptional day, a black swan (480+).</li>
          <li>Play every day to keep your streak. Past days (the last 10) and mini-games are free, but only the day’s own challenge, played on the day, earns a bird.</li>
          <li>Log in (optional) to keep your progress on every device.</li>
        </ol>
      </Modal>
    </div>
  );
}

export function Section({ n, title, right, children }: { n: number; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  const id = `lp-sec-${n}`;
  return (
    <section className="lp-sec" aria-labelledby={id}>
      <div className="lp-sec-head">
        <h2 id={id}>{title}</h2>
        {right && <span className="lp-right">{right}</span>}
      </div>
      {children}
    </section>
  );
}

/** Section 2: friends groups with today's board inline. */
function FriendsSection() {
  const online = useOnline();
  const { today } = useApp();
  const toast = useToast();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [gid, setGid] = useState<string>();
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (online.status !== 'in') { setGroups(null); return; }
    online.groups().then((gs) => { setGroups(gs); setGid((c) => (c && gs.some((g) => g.id === c) ? c : gs[0]?.id)); }).catch((e) => setError(e.message));
  }, [online.status, online.groups]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!gid) return;
    online.board(gid, today).then(setRows).catch((e) => setError(e.message));
  }, [gid, today, online.board, online.submissions]); // eslint-disable-line react-hooks/exhaustive-deps

  const group = groups?.find((g) => g.id === gid);
  const playedCount = rows?.filter((r) => r.score != null).length ?? 0;
  const right = online.status !== 'in' ? 'Optional' : !groups ? '' : groups.length === 0 ? '0 groups' : rows ? `${playedCount} of ${rows.length} played today` : '';
  const invite = async () => {
    if (!group) return;
    const url = `${location.origin}${location.pathname}#/join/${group.invite_code}`;
    const text = `Join my ${APP.name} group "${group.name}": ${url} (code ${group.invite_code})`;
    try {
      if (navigator.share) await navigator.share({ title: APP.name, text, url });
      else { await navigator.clipboard.writeText(text); toast('Invite copied'); }
    } catch { /* cancelled */ }
  };

  return (
    <Section n={2} title="Friends" right={right}>
      {online.status !== 'in' ? (
        <div className="card stack">
          <p className="small" style={{ margin: 0 }}>Compete with friends in a private group.</p>
          <button className="btn block" onClick={() => navigate('/account')}><Icon name="users" size={16} /> Create a free account or log in</button>
        </div>
      ) : error ? (
        <div className="card small" role="alert">Couldn’t load your groups: {error}</div>
      ) : !groups ? (
        <div className="card small muted">Loading your groups…</div>
      ) : groups.length === 0 ? (
        <div className="card stack">
          <p className="small" style={{ margin: 0 }}>You’re not in a group yet. Start one for your year, team or ward and invite friends with a code, or join one with a code you were sent.</p>
          <button className="btn block" onClick={() => navigate('/friends')}><Icon name="plus" size={16} /> Create or join a group</button>
        </div>
      ) : (
        <div className="card">
          {groups.length > 1 && (
            <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
              {groups.map((g) => <button key={g.id} className={`chip ${g.id === gid ? 'on' : ''}`} aria-pressed={g.id === gid} onClick={() => { setRows(null); setGid(g.id); }}>{g.name}</button>)}
            </div>
          )}
          {groups.length === 1 && <div className="board-title">{group?.name}</div>}
          {!rows ? <p className="muted small">Loading…</p> : (
            <ol className="board">
              {rows.slice(0, 6).map((r, i) => (
                <li key={r.user_id} className={r.is_me ? 'me' : ''}>
                  <span className={`rank ${r.score != null ? '' : 'board-rank-blank'}`}>{r.score != null ? i + 1 : ''}</span>
                  <span className="who">
                    <span className="name">{r.is_me ? 'You' : r.display_name}</span>
                  </span>
                  {r.score != null ? (
                    <span className="row" style={{ gap: 6 }}>
                      <span className="score">{r.score}</span>
                    </span>
                  ) : <span className="not-played">Not played</span>}
                </li>
              ))}
            </ol>
          )}
          <div className="board-foot">
            <button className="link-btn icon-link" onClick={invite} aria-label="Invite friends"><Icon name="share" size={16} /> Invite</button>
            <button className="link-btn" onClick={() => navigate(gid ? `/friends?g=${gid}` : '/friends')}>See all</button>
          </div>
        </div>
      )}
    </Section>
  );
}

