import React, { useMemo, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { navigate } from '../router.ts';
import { PageHead, Seg, Switch, useToast } from '../components.tsx';
import { launchSpecialty, previewSpecialty, type SpecialtyOptions } from '../launch.ts';
import { CATEGORIES, type Difficulty } from '../../engine/types.ts';

export function SpecialtyPage() {
  const api = useApp();
  const { bank, settings, specialtiesInBank } = api;
  const toast = useToast();
  const [chosen, setChosen] = useState<string[]>(settings.preferredSpecialties.filter((s) => specialtiesInBank.includes(s as any)));
  const [count, setCount] = useState(7);
  const [difficulty, setDifficulty] = useState<Difficulty | 'Mixed'>(settings.difficulty);
  const [timeLimit, setTimeLimit] = useState<number | null>(settings.timeLimit);
  const [sub, setSub] = useState<string | null>(null);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const q of bank) if (q.reviewStatus !== 'Disabled') {
      m[q.specialty] = (m[q.specialty] ?? 0) + 1;
      if (q.category) m[q.category] = (m[q.category] ?? 0) + 1;
    }
    return m;
  }, [bank]);
  const subs = useMemo(() => {
    const m = new Map<string, number>();
    for (const q of bank) if (q.reviewStatus !== 'Disabled' && (!chosen.length || chosen.includes(q.specialty) || (!!q.category && chosen.includes(q.category)))) m.set(q.subspecialty, (m.get(q.subspecialty) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [bank, chosen]);

  const opts: SpecialtyOptions = { specialties: sub ? [sub] : chosen, count, difficulty, timeLimit, explanations: 'end' };
  const preview = previewSpecialty(api, opts);
  const available = preview.ids.length;

  const go = (allowShort = false) => {
    const r = launchSpecialty(api, opts, allowShort);
    if (!r.ok) return toast(r.message);
    navigate('/game');
  };

  const toggle = (s: string) => {
    setSub(null);
    setChosen((c) => (c.includes(s) ? c.filter((x) => x !== s) : [...c, s]));
  };

  return (
    <div>
      <PageHead title="Specialty Challenge" />
      {CATEGORIES.some((c) => counts[c]) && (
        <>
          <div className="section-title" style={{ marginTop: 0 }}>Daily categories (quick-fire prompts)</div>
          <div className="row wrap" style={{ gap: 6 }}>
            {CATEGORIES.filter((c) => counts[c]).map((s) => (
              <button key={s} className={`chip ${chosen.includes(s) ? 'on' : ''}`} aria-pressed={chosen.includes(s)} onClick={() => toggle(s)}>
                {s} <span className="faint tiny">{counts[s]}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="section-title">Specialties (all question styles) {chosen.length ? `· ${chosen.length} chosen` : ''}</div>
      <div className="row wrap" style={{ gap: 6 }}>
        {specialtiesInBank.map((s) => (
          <button key={s} className={`chip ${chosen.includes(s) ? 'on' : ''}`} aria-pressed={chosen.includes(s)} onClick={() => toggle(s)}>
            {s} <span className="faint tiny">{counts[s]}</span>
          </button>
        ))}
      </div>
      <details className="disclose mt">
        <summary>Narrow to one subspecialty</summary>
        <div className="row wrap" style={{ gap: 6 }}>
          {subs.map(([s, n]) => (
            <button key={s} className={`chip ${sub === s ? 'on' : ''}`} aria-pressed={sub === s} onClick={() => setSub(sub === s ? null : s)}>
              {s} <span className="faint tiny">{n}</span>
            </button>
          ))}
        </div>
      </details>

      <div className="section-title">Questions</div>
      <Seg label="Number of questions" value={count} onChange={setCount} options={[5, 7, 10, 15, 20, 30].map((n) => ({ value: n, label: String(n) }))} />
      <div className="section-title">Difficulty</div>
      <Seg label="Difficulty" value={difficulty} onChange={setDifficulty} options={(['Mixed', 'Basic', 'Intermediate', 'Advanced'] as const).map((d) => ({ value: d, label: d }))} />
      <div className="section-title">Time per question</div>
      <Seg label="Time per question" value={timeLimit ?? 0} onChange={(v) => setTimeLimit(v === 0 ? null : v)} options={[{ value: 15, label: '15s' }, { value: 30, label: '30s' }, { value: 45, label: '45s' }, { value: 60, label: '60s' }, { value: 0, label: 'Off' }]} />

      <div className="mt-lg">
        {preview.shortfall ? (
          <div className="card flat" style={{ borderColor: 'var(--warn)' }}>
            <p className="small" style={{ marginTop: 0 }}>
              Only <strong>{available}</strong> question{available === 1 ? '' : 's'} match{available === 1 ? 'es' : ''} these filters (you asked for {count}). Add specialties, change the difficulty, or play a shorter game.
            </p>
            <button className="btn primary block" disabled={!available} onClick={() => go(true)}>Play {available} question{available === 1 ? '' : 's'}</button>
          </div>
        ) : (
          <button className="btn primary block" onClick={() => go()}>Start {count} questions</button>
        )}
        <p className="small muted center mt">
          Games that aren't 7 questions are scaled to the 700-seed scale for birds. You'll see both scores.
        </p>
      </div>
    </div>
  );
}
