import React, { useEffect } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { AnimalArt } from '../Animals.tsx';
import { PageHead } from '../components.tsx';
import { addDays, formatDateKey } from '../../engine/dates.ts';
import { categoriesOf } from '../../engine/selection.ts';
import { oldestPlayable, PAST_DAYS } from '../launch.ts';
import { useStartDay } from './Home.tsx';
import { useOnline } from '../../online/OnlineContext.tsx';

/** Past days, newest first, back to the oldest playable day. */
export function pastDays(today: string, limit = PAST_DAYS): string[] {
  const oldest = oldestPlayable(today);
  const out: string[] = [];
  for (let d = addDays(today, -1); d >= oldest && out.length < limit; d = addDays(d, -1)) out.push(d);
  return out;
}

/** Makes sure each past day has its question set, so its categories can be previewed. */
function useDaySets(dates: string[]) {
  const { ensureDailySet, ready, data } = useApp();
  const online = useOnline();
  const missing = dates.filter((d) => !data.dailySets[d]?.length);
  useEffect(() => {
    if (!ready) return;
    // Oldest first: each day avoids the questions of the days before it. Days that already
    // have a set are passed too, so retired questions in them get swapped for their replacements.
    for (const d of [...dates].sort()) ensureDailySet(d);
    // Then swap in the server's official sets, so every player sees the same days.
    for (const d of dates) void online.dailySetReady(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, dates.join(), missing.join()]);
}

/** Words separated by dots; each item (and its dot) stays on one line. */
export function DotList({ items }: { items: string[] }) {
  // Each dot sits before its item; a dot that would start a new line is clipped, so wrapped
  // lists never end a line with a dangling "·".
  return <span className="dot-list"><span className="dot-list-in">{items.map((c) => <span key={c} className="dot-item">{c}</span>)}</span></span>;
}

function Cats({ ids }: { ids?: string[] }) {
  const { qmap } = useApp();
  const cats = ids?.length ? categoriesOf(ids, qmap) : [];
  if (!cats.length) return null;
  return <div className="day-cats"><DotList items={cats} /></div>;
}

/** A list of days with a categories preview: tomorrow (locked), then past days to play or review. */
export function DayList({ dates, showTomorrow = false, opensIn }: { dates: string[]; showTomorrow?: boolean; opensIn?: string }) {
  const { today, data, officialDaily } = useApp();
  const { startDay, opening } = useStartDay();
  useDaySets(dates);
  const tomorrow = addDays(today, 1);
  return (
    <ul className="list card day-list" style={{ padding: '0 16px' }}>
      {showTomorrow && (
        <li className="spread day-row locked">
          <div className="row" style={{ minWidth: 0, alignItems: 'flex-start' }}>
            <div className="day-bird"><div className="lp-empty-bed" aria-hidden>🔒</div></div>
            <div style={{ minWidth: 0 }}>
              <div className="day-date">Tomorrow</div>
              <div className="day-cats">{opensIn ? `Opens in ${opensIn}` : 'Opens at midnight'}</div>
            </div>
          </div>
        </li>
      )}
      {dates.map((d) => {
        const g = officialDaily(d);
        const replay = data.games.filter((x) => x.config.date === d && !x.config.official).sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))[0];
        const shown = g ?? replay;
        return (
          <li key={d} className="spread day-row">
            <div className="row" style={{ minWidth: 0, alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <div className="day-date">{d === addDays(today, -1) ? 'Yesterday' : formatDateKey(d, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
                <Cats ids={data.dailySets[d]} />
              </div>
            </div>
            <div className="row" style={{ gap: 6, flex: 'none' }}>
              {shown
                ? <button className="btn sm" onClick={() => navigate(`/results/${shown.id}`)}>Review</button>
                : <button className="btn sm" disabled={!!opening} onClick={() => void startDay(d)}>{opening === d ? 'Loading…' : 'Play'}</button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ArchivePage() {
  const { today } = useApp();
  const dates = pastDays(today);
  return (
    <div>
      <PageHead title="Past days" />
      <p className="muted small">
        Every daily challenge from the last {PAST_DAYS} days is free to play. Birds only join your aviary when you play a day’s challenge on the day itself, so past days are just for fun and practice.
      </p>
      <DayList dates={dates} />
      {!dates.length && <p className="small muted center mt">No past days yet. Come back tomorrow!</p>}
    </div>
  );
}
