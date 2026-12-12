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
import { AnimalArt } from '../Animals.tsx';
import { ANIMALS, animalInfo } from '../../engine/scoring.ts';
import { navigate } from '../router.ts';
import { useShare } from '../share.ts';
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
      return { id, info: ANIMALS.find((a) => a.id === id)!, total: games.length };
    });
  }, [data.games]);

  // Stats from the daily challenge played on the day.
  const dailies = data.games.filter((g) => g.config.mode === 'daily' && g.config.official);
  const best = dailies.reduce((m, g) => Math.max(m, g.summary.total), 0);
  const birds = dailies.filter((g) => g.summary.animal).length;
  const professor = dailies.reduce((n, g) => n + g.runs.filter((r) => r.status === 'correct' && r.tier === 'Professor').length, 0);
  const st = generalStats(data.games, today);

  const [name, setName] = useState(online.displayName);
  useEffect(() => setName(online.displayName), [online.displayName]);
  useEffect(() => {
    if (focus === 'settings') document.getElementById('lp-sec-4')?.scrollIntoView({ block: 'start' });
  }, [focus]);
  const { share } = useShare();
  const invite = () => share(null);

  return (
    <div>
      <PageHead title="My aviary" />

      <Section n={1} title="Your numbers">
        <div className="stat-grid card">
          <Stat label="Streak" v={st.currentStreak} />
          <Stat label="Best score" v={best} />
          <Stat label="Birds" v={birds} />
          <Stat label="Professor answers" v={professor} />
        </div>
      </Section>

      <Section n={2} title="Bird register">
        <div className="stable-grid">
          {rows.map((r) => (
            <div key={r.id} className={`card stable-cell ${r.total ? '' : 'locked'}`} aria-label={`${r.info.name}: ${r.total} collected`}>
              <AnimalArt id={r.id} size={72} title={r.info.name} />
              <div className="stable-name">{r.info.name}</div>
              <div className="stable-count">{r.total}</div>
            </div>
          ))}
        </div>

      </Section>


      <Section n={4} title="Account & settings">
        <div className="card stack">
          {online.status === 'in' ? (
            <>
              <label className="field"><span>Display name</span>
                <div className="row">
                  <input className="input" style={{ flex: 1 }} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
                  <button className="btn" disabled={!name.trim() || name.trim() === online.displayName} onClick={() => online.rename(name).then(() => toast('Name updated')).catch((e) => toast(e.message))}>Save</button>
                </div>
              </label>
              <p className="small">Shown to friends on the leaderboard. Signed in as {online.user?.email}.</p>
            </>
          ) : (
            <>
              <p className="small">You’re playing as a guest, so progress is saved on this device only.</p>
              <div className="btn-stack">
                <button className="btn sm primary block" onClick={() => navigate('/account?mode=in')}>Log in</button>
                <button className="btn sm block" onClick={() => navigate('/account')}>Create a free account</button>
                <button className="btn sm block" onClick={invite}><Icon name="share" size={14} /> Invite friends</button>
              </div>
            </>
          )}
          {online.status === 'in' && <button className="btn sm block" onClick={invite}><Icon name="share" size={14} /> Invite friends</button>}
          {online.status === 'in' && <button className="btn sm block" onClick={acts.logOut}>Log out</button>}
        </div>
        <SettingsBody />
        <p className="center mt"><button className="link-btn" onClick={() => navigate('/')}>← Back to Fledged</button></p>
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
