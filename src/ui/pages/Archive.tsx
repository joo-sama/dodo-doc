import React, { useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { AnimalArt } from '../Animals.tsx';
import { PageHead } from '../components.tsx';
import { addDays, daysBetween, formatDateKey } from '../../engine/dates.ts';
import { APP } from '../../config.ts';
import { launchDaily } from '../launch.ts';
import { useStart } from './Home.tsx';

export function ArchivePage() {
  const { today, data, officialDaily } = useApp();
  const start = useStart();
  const [limit, setLimit] = useState(30);
  const first = [APP.archiveStart, ...Object.keys(data.dailySets)].sort()[0];
  const total = Math.max(0, daysBetween(first, today)) + 1;
  const dates = Array.from({ length: Math.min(limit, total) }, (_, i) => addDays(today, -i));
  return (
    <div>
      <PageHead title="Archive" />
      <p className="muted small">Every daily challenge, free to replay. Replays never change your original score or streak.</p>
      <ul className="list card" style={{ padding: '0 14px' }}>
        {dates.map((d) => {
          const g = officialDaily(d);
          const replays = data.games.filter((x) => x.config.date === d && !x.config.official).length;
          return (
            <li key={d} className="spread">
              <div className="row" style={{ minWidth: 0 }}>
                <div style={{ width: 44, flex: 'none' }}>
                  {g?.summary.animal ? <AnimalArt id={g.summary.animal} size={40} /> : <div style={{ width: 40, height: 40, borderRadius: 20, border: '1.5px dashed var(--line)' }} />}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{d === today ? 'Today' : formatDateKey(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
                  <div className="small muted">
                    {g ? `${g.summary.total}/700${g.summary.darkHorse ? ' · ✦ Rare answer' : ''}` : d === today ? 'Not played yet' : 'Not played on the day'}
                    {replays ? ` · ${replays} replay${replays > 1 ? 's' : ''}` : ''}
                  </div>
                </div>
              </div>
              <div className="row" style={{ gap: 6, flex: 'none' }}>
                {g && <button className="btn sm" onClick={() => navigate(`/results/${g.id}`)}>Review</button>}
                <button className="btn sm primary" onClick={() => start((a) => launchDaily(a, d))}>{g || d !== today ? 'Play' : 'Start'}</button>
              </div>
            </li>
          );
        })}
      </ul>
      {total > limit && <button className="btn block mt" onClick={() => setLimit(limit + 30)}>Show older days</button>}
    </div>
  );
}
