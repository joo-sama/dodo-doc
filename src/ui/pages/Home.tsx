import React, { useEffect, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { AnimalArt } from '../Animals.tsx';
import { CarrotCount, DISCLAIMER, useToast } from '../components.tsx';
import { addDays, formatDateKey } from '../../engine/dates.ts';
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
import { useOnline, type BoardRow, type Group } from '../../online/OnlineContext.tsx';
import { useAccountActions } from './Account.tsx';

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
  const toast = useToast();
  const acts = useAccountActions();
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

  const name = online.status === 'in' ? online.displayName || 'Doctor' : 'Guest';
  const recent = data.games
    .filter((g) => g.config.official && g.config.date && g.config.date < today)
    .sort((x, y) => (y.config.date! < x.config.date! ? -1 : 1))
    .slice(0, 4);
  const pastDays = [1, 2, 3, 4].map((i) => addDays(today, -i)).filter((d) => d >= APP.archiveStart);
  const shareAviary = async () => {
    const url = `${location.origin}${location.pathname}`;
    const text = `My ${APP.name} aviary: ${birds} bird${birds === 1 ? '' : 's'}, ${stats.currentStreak}-day streak. Daily medical trivia, free:`;
    try {
      if (navigator.share) await navigator.share({ title: APP.name, text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Copied to share'); }
    } catch { /* cancelled */ }
  };
  const showHowTo = () => {
    const el = document.getElementById('how-to-play') as HTMLDetailsElement | null;
    if (el) { el.open = true; el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); }
  };

  return (
    <div className="landing">
      <header className="card lp-head">
        <div className="spread">
          <div className="brand">
            <AnimalArt id="dodo" size={44} title="" />
            <div>
              <div className="brand-name">{APP.name}</div>
              <div className="brand-date">{APP.tagline}</div>
            </div>
          </div>
          <div className="row" style={{ gap: 2 }}>
            <button className="icon-btn" onClick={() => navigate('/account')} aria-label={online.status === 'in' ? 'Account' : 'Log in'} title={online.status === 'in' ? name : 'Log in'}>
              <Icon name="user" />
            </button>
            <button className="icon-btn" onClick={() => navigate('/settings')} aria-label="Settings">
              <Icon name="settings" />
            </button>
          </div>
        </div>
        <div className="lp-strip">
          <span>7 prompts × 30s</span>
          <span>{online.status === 'in' ? `Dr ${name}` : <button className="link-btn" onClick={() => navigate('/account')}>Guest</button>}</span>
          <span>{formatDateKey(today, { day: 'numeric', month: 'short' })}</span>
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

      <section className="card aviary-card mt" aria-labelledby="aviary-h">
        <div className="spread">
          <strong id="aviary-h">Your aviary</strong>
          <span className="pill carrot" title="Current daily streak"><Icon name="flame" size={14} /> {stats.currentStreak}-day streak</span>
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
        ) : (
          <div className="lp-aviary-foot">
            <span>{sick && curedToday ? `💚 ${animalInfo(sick).name} is better` : owned.length ? 'Tap the grass to feed' : 'No birds yet'}</span>
            <span>{birds} bird{birds === 1 ? '' : 's'}</span>
            <button className="link-btn" onClick={shareAviary}>Share <Icon name="share" size={14} /></button>
          </div>
        )}
      </section>
      {vetOpen && sick && (
        <VetVisit bird={sick} open onClose={() => setVetOpen(false)} onCured={() => setCelebrate({ id: sick, n: Date.now() })} />
      )}

      <Section n={1} title="Today’s challenge" right={`Next in ${hms}`}>
        <div className="card hero">
          <div className="hero-kicker">{formatDateKey(today, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          {themes.length > 0 && (
            <div className="theme-chips on-hero" aria-label="Today's categories" style={{ marginTop: 8 }}>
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
              <div className="row mt wrap">
                <button className="btn on-hero" onClick={() => navigate(`/results/${done.id}`)}>Results →</button>
                <button className="btn on-hero-ghost" onClick={() => start((a) => launchDaily(a))}>Replay as practice</button>
              </div>
            </>
          ) : (
            <>
              <p style={{ margin: '12px 0 14px', opacity: 0.9 }}>Seven prompts, thirty seconds each. Type any correct answer: the rarer it is, the more seeds you earn.</p>
              <button className="btn on-hero block" onClick={() => (dailyInProgress ? navigate('/game') : start((a) => launchDaily(a)))}>
                <Icon name="play" size={18} /> {dailyInProgress ? 'Continue today’s challenge' : 'Play today'}
              </button>
            </>
          )}
          <button className="link-btn lp-howto" onClick={showHowTo}>How to play →</button>
        </div>
      </Section>

      <FriendsSection />

      <Section n={3} title="More ways to play" right="All free">
        <div className="mode-grid">
          <button className="card card-link mode-card featured" onClick={() => start(launchUnlimited)}>
            <span className="mode-icon"><Icon name="infinity" /></span>
            <span style={{ flex: 1 }}>
              <strong>Unlimited play</strong>
              <span className="small muted" style={{ display: 'block' }}>Can’t wait till tomorrow? Fresh 7-question games, as many as you like</span>
            </span>
            <Icon name="play" />
          </button>
          <ModeCard icon="puzzle" title="Mini-games" sub="Stitch, Odds, Triads and more" onClick={() => navigate('/mini')} />
          <ModeCard icon="target" title="Specialty" sub="Pick specialties, length and timer" onClick={() => navigate('/specialty')} />
          <ModeCard icon="refresh" title="Revision" sub="Missed and due questions" onClick={() => start((a) => launchRevision(a))} />
          <ModeCard icon="leaf" title="Zen" sub="Untimed, hints, learn freely" onClick={() => start((a) => launchZen(a), true)} />
          <ModeCard icon="heart" title="Survival" sub="Three lives. How far can you go?" onClick={() => start(launchSurvival)} />
        </div>
      </Section>

      <Section n={4} title="Past days" right="Every day free">
        <ul className="list card" style={{ padding: '0 14px' }}>
          {pastDays.map((d) => {
            const g = officialDaily(d);
            return (
              <li key={d} className="spread">
                <div className="row" style={{ minWidth: 0 }}>
                  <div style={{ width: 36, flex: 'none' }}>
                    {g?.summary.animal ? <AnimalArt id={g.summary.animal} size={32} /> : <div className="lp-empty-bed" />}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{d === addDays(today, -1) ? 'Yesterday' : formatDateKey(d, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
                    <div className="small muted">{g ? `${g.summary.total} seeds${g.summary.darkHorse ? ' · ✦' : ''}` : 'Not played'}</div>
                  </div>
                </div>
                {g
                  ? <button className="btn sm" onClick={() => navigate(`/results/${g.id}`)}>Results</button>
                  : <button className="btn sm primary" onClick={() => start((a) => launchDaily(a, d))}>Play</button>}
              </li>
            );
          })}
        </ul>
        <button className="btn block mt" onClick={() => navigate('/archive')}><Icon name="calendar" size={18} /> Full archive</button>
      </Section>

      <Section n={5} title="Recent birds" right={`${birds} earned`}>
        {recent.length ? (
          <div className="lp-birds">
            {recent.map((g) => (
              <button key={g.id} className="card card-link lp-bird" onClick={() => navigate(`/results/${g.id}`)}>
                {g.summary.animal ? <AnimalArt id={g.summary.animal} size={44} /> : <span className="no-bird"><AnimalArt id="chicken" size={44} title="" /></span>}
                <span className="small" style={{ fontWeight: 600 }}>{formatDateKey(g.config.date!, { day: 'numeric', month: 'short' })}</span>
                <span className="small muted">{g.summary.total} seeds</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="card small muted">Play a daily challenge and your bird for the day shows up here. Score 30 seeds for a chicken, 340 for a dodo.</div>
        )}
        <div className="stat-tiles mt">
          <div className="tile"><div className="v">{stats.currentStreak}</div><div className="l">Streak</div></div>
          <div className="tile"><div className="v">{stats.bestGameScore}</div><div className="l">Best</div></div>
          <div className="tile"><div className="v">{birds}</div><div className="l">Birds</div></div>
          <div className="tile"><div className="v"><CarrotCount n={stats.carrots} label={false} /></div><div className="l">Seeds</div></div>
        </div>
        <div className="lp-links mt">
          <LinkCard icon="stable" title="My aviary" sub={ach ? `Latest: ${ach.icon} ${ach.name}` : 'Birds and achievements'} to="/aviary" />
          <LinkCard icon="book" title="Notebook" sub="Saved and missed questions" to="/notebook" />
          <LinkCard icon="chart" title="Stats" sub="Scores by specialty" to="/stats" />
          <LinkCard icon="settings" title="Settings" sub="Theme, text size, backup" to="/settings" />
        </div>
      </Section>

      <footer className="lp-foot">
        <details id="how-to-play" className="card">
          <summary><strong>How to play</strong></summary>
          <ol className="small">
            <li>Each day there are seven prompts, such as “a cause of clubbing”. You get 30 seconds for each.</li>
            <li>Type any correct answer. Common answers earn a few seeds; rarer correct answers earn more (up to 100).</li>
            <li>Your total decides the bird you raise that day: chicken (30+), kiwi (80+), ostrich (160+), peacock (250+) or dodo (340+).</li>
            <li>Play every day to keep your streak. Past days and the extra modes are free but don’t change your daily score.</li>
            <li>Log in (optional) to keep progress on every device and join a friends leaderboard.</li>
          </ol>
        </details>
        <div className="lp-foot-links">
          <button className="link-btn" onClick={() => navigate('/bank')}>Question bank</button>
          <button className="link-btn" onClick={() => navigate('/settings')}>Settings &amp; backup</button>
        </div>
        <div className="lp-foot-links">
          {online.status === 'in' ? (
            <>
              <span>Signed in as <strong>{name}</strong></span>
              <button className="link-btn" onClick={acts.logOut}>Log out</button>
              <button className="link-btn danger-text" onClick={acts.deleteAccount}>Delete account</button>
            </>
          ) : (
            <>
              <span>Playing as a guest. Progress stays on this device.</span>
              <button className="link-btn" onClick={() => navigate('/account')}>Log in or sign up</button>
            </>
          )}
        </div>
        <p className="disclaimer">{DISCLAIMER}</p>
        <p className="small muted center">
          <strong>About.</strong> {APP.name} is a free daily medical trivia game for students and doctors, with no ads or tracking. Questions are original and drafted with AI help; flag anything doubtful.
        </p>
      </footer>
    </div>
  );
}

function Section({ n, title, right, children }: { n: number; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  const id = `lp-sec-${n}`;
  return (
    <section className="lp-sec" aria-labelledby={id}>
      <div className="lp-sec-head">
        <span className="lp-num" aria-hidden>{n}</span>
        <h2 id={id}>{title}</h2>
        {right && <span className="lp-right">{right}</span>}
      </div>
      {children}
    </section>
  );
}

function LinkCard({ icon, title, sub, to }: { icon: string; title: string; sub: string; to: string }) {
  return (
    <button className="card card-link tight lp-link" onClick={() => navigate(to)}>
      <span className="mode-icon"><Icon name={icon} size={20} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong>{title}</strong>
        <span className="small muted" style={{ display: 'block' }}>{sub}</span>
      </span>
      <span aria-hidden>→</span>
    </button>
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
          <p className="small" style={{ margin: 0 }}>Start a private group, share the invite code and see who scores most on each day’s challenge. Logging in also keeps your streak and birds safe on every device.</p>
          <button className="btn primary block" onClick={() => navigate('/account')}><Icon name="users" size={18} /> Create a free account or log in</button>
        </div>
      ) : error ? (
        <div className="card small" role="alert">Couldn’t load your groups: {error}</div>
      ) : !groups ? (
        <div className="card small muted">Loading your groups…</div>
      ) : groups.length === 0 ? (
        <div className="card stack">
          <p className="small" style={{ margin: 0 }}>You’re not in a group yet. Start one for your year, team or ward and invite friends with a code, or join one with a code you were sent.</p>
          <button className="btn primary block" onClick={() => navigate('/friends')}><Icon name="plus" size={18} /> Create or join a group</button>
        </div>
      ) : (
        <div className="card">
          {groups.length > 1 && (
            <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
              {groups.map((g) => <button key={g.id} className={`chip ${g.id === gid ? 'on' : ''}`} aria-pressed={g.id === gid} onClick={() => { setRows(null); setGid(g.id); }}>{g.name}</button>)}
            </div>
          )}
          {groups.length === 1 && <strong>{group?.name}</strong>}
          {!rows ? <p className="muted small">Loading…</p> : (
            <ol className="board">
              {rows.slice(0, 6).map((r, i) => (
                <li key={r.user_id} className={r.is_me ? 'me' : ''}>
                  <span className="rank">{r.score != null ? i + 1 : '–'}</span>
                  <span className="who">
                    <strong>{r.display_name}{r.is_me ? ' (you)' : ''}</strong>
                    <span className="small muted">{r.streak > 0 ? `🔥 ${r.streak} · ` : ''}{r.week_total} this week</span>
                  </span>
                  {r.score != null ? (
                    <span className="row" style={{ gap: 6 }}>
                      {r.bird && <AnimalArt id={r.bird as AnimalId} size={26} />}
                      <span className="score">{r.score}{r.rare ? ' ✦' : ''}</span>
                    </span>
                  ) : <span className="small muted">not yet</span>}
                </li>
              ))}
            </ol>
          )}
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn primary sm" onClick={invite}><Icon name="share" size={16} /> Invite friends</button>
            <button className="btn sm" onClick={() => navigate(gid ? `/friends?g=${gid}` : '/friends')}>Full leaderboard &amp; groups →</button>
          </div>
        </div>
      )}
    </Section>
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
