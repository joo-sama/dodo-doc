import React, { useMemo, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { PageHead, Seg, fmtDuration, fmtMs, pct, useSpell } from '../components.tsx';
import { ColumnChart, TierBar, TierLegend } from '../Charts.tsx';
import { allRuns, dailySeries, generalStats, knowledgeProfile, MIN_ATTEMPTS_FOR_LABEL, specialtyStats } from '../../engine/stats.ts';
import type { GameRecord } from '../../engine/game.ts';
import { SPECIALTIES, TIERS, type Tier } from '../../engine/types.ts';
import { formatDateKey } from '../../engine/dates.ts';

type Range = 7 | 30 | 90 | 0;
type Kind = 'all' | 'daily' | 'practice';

export function StatsPage() {
  const { data, today, qmap, tzDate } = useApp();
  const spell = useSpell();
  const [range, setRange] = useState<Range>(30);
  const [kind, setKind] = useState<Kind>('all');
  const now = Date.now();
  const filter = (g: GameRecord) =>
    (kind === 'all' || (kind === 'daily' ? g.config.mode === 'daily' && g.config.official : !(g.config.mode === 'daily' && g.config.official))) &&
    (range === 0 || (g.finishedAt ?? g.createdAt) >= now - range * 86400000);
  const games = data.games.filter(filter);
  const gs = generalStats(games, today);
  const all = generalStats(data.games, today);
  const spec = useMemo(() => specialtyStats(games, qmap), [games, qmap]);
  const profile = useMemo(() => knowledgeProfile(data.games, qmap, [...SPECIALTIES], now), [data.games, qmap]);
  const days = range === 0 ? Math.min(365, Math.max(7, Math.ceil((now - (data.games[0]?.createdAt ?? now)) / 86400000) + 1)) : range;
  const series = dailySeries(data.games, days, today, tzDate, filter);
  const tiers = Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<Tier, number>;
  for (const { run } of allRuns(games)) if (run.tier && run.status === 'correct') tiers[run.tier]++;

  if (!data.games.length) {
    return (
      <div>
        <PageHead title="Statistics" back={null} />
        <div className="card center"><p>No games yet. Play a game and your statistics will appear here.</p></div>
      </div>
    );
  }

  return (
    <div>
      <PageHead title="Statistics" back={null} />
      <div className="stack">
        <Seg label="Time range" value={range} onChange={setRange} options={[{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }, { value: 0, label: 'All' }]} />
        <Seg label="Game type" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All games' }, { value: 'daily', label: 'Daily' }, { value: 'practice', label: 'Practice' }]} />
      </div>

      <div className="grid3 mt">
        <Tile v={gs.games} l="Games" />
        <Tile v={gs.questions} l="Questions" />
        <Tile v={gs.correct} l="Correct" />
        <Tile v={pct(gs.accuracy)} l="Accuracy" />
        <Tile v={gs.carrots} l="Carrots" />
        <Tile v={Math.round(gs.avgGameScore)} l="Avg game" />
        <Tile v={gs.bestGameScore} l="Best game" />
        <Tile v={fmtMs(gs.avgResponseMs)} l="Avg answer" />
        <Tile v={fmtDuration(gs.totalPlayMs)} l="Play time" />
      </div>
      <div className="grid2 mt">
        <Tile v={`${all.currentStreak} 🔥`} l="Current streak" />
        <Tile v={all.longestStreak} l="Longest streak" />
      </div>

      <div className="section-title">Carrots per day</div>
      <div className="card"><ColumnChart label="Carrots earned per day" valueLabel="carrots" data={series.map((d) => ({ key: d.date, label: formatDateKey(d.date, { day: 'numeric', month: 'short' }), value: d.carrots }))} /></div>

      <div className="section-title">Answer rarity</div>
      <div className="card stack">
        <TierBar tiers={tiers} height={16} />
        <TierLegend />
        <div className="small muted">{TIERS.map((t) => `${t} ${tiers[t]}`).join(' · ')}</div>
      </div>

      <div className="section-title">Knowledge profile</div>
      <div className="card stack small">
        <p className="muted" style={{ margin: 0 }}>Based on all games. A specialty needs at least {MIN_ATTEMPTS_FOR_LABEL} questions before it's called strong or weak.</p>
        <Profile title="Strongest" items={profile.strongest.map((s) => `${s.specialty} (avg ${Math.round(s.avgScore)} 🥕, ${s.attempts} Qs)`)} empty="Not enough data yet" />
        <Profile title="Needs work" items={profile.weakest.map((s) => `${s.specialty} (avg ${Math.round(s.avgScore)} 🥕, ${s.attempts} Qs)`)} empty="Not enough data yet" />
        <Profile title="Most improved (last 30 days)" items={profile.mostImproved.map((s) => `${s.specialty} (+${Math.round(s.delta)} 🥕 per question, ${s.attempts} Qs)`)} empty="Not enough data yet" />
        <Profile title="Frequently missed topics" items={profile.missedTopics.map((t) => `${spell(t.tag)} (${t.misses} misses)`)} empty="None yet" />
        <Profile title="Little or no data" items={profile.untested} empty="You've covered every specialty" />
      </div>

      <div className="section-title">By specialty</div>
      <div className="card">
        {spec.length === 0 && <p className="muted small">No questions in this range.</p>}
        {spec.map((s) => (
          <details key={s.specialty} className="disclose" style={{ borderBottom: '1px solid var(--line)' }}>
            <summary style={{ color: 'var(--text)', display: 'block' }}>
              <div className="hbar-row" style={{ padding: 0 }}>
                <span>{s.specialty}</span>
                <div className="bar"><div style={{ width: pct(s.accuracy) }} /></div>
                <span className="nowrap">{pct(s.accuracy)} <span className="faint tiny">n={s.attempts}</span></span>
              </div>
            </summary>
            <div className="small stack" style={{ padding: '4px 0 12px' }}>
              <div className="grid3">
                <Tile v={s.attempts} l="Attempted" />
                <Tile v={s.avgScore.toFixed(0)} l="Avg 🥕" />
                <Tile v={fmtMs(s.avgResponseMs)} l="Avg time" />
              </div>
              <TierBar tiers={s.tiers} />
              <div className="muted">Recently seen:</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {s.recent.map((id) => <li key={id}>{qmap.get(id) ? spell(qmap.get(id)!.question) : id}</li>)}
              </ul>
            </div>
          </details>
        ))}
      </div>
      <p className="disclaimer">Game statistics reflect trivia performance only. They are not an assessment of clinical competence.</p>
    </div>
  );
}

function Tile({ v, l }: { v: React.ReactNode; l: string }) {
  return <div className="tile"><div className="v" style={{ fontSize: '1.1rem' }}>{v}</div><div className="l">{l}</div></div>;
}

function Profile({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div>
      <strong>{title}</strong>
      <div className="muted">{items.length ? items.join(' · ') : empty}</div>
    </div>
  );
}
