import React, { useMemo, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { PageHead, download, useConfirm, useSpell, useToast } from '../components.tsx';
import { Icon } from '../Icons.tsx';
import { navigate } from '../router.ts';
import { launchPractice } from '../launch.ts';
import { useStart } from './Home.tsx';
import type { NotebookEntry } from '../../storage/model.ts';
import type { Question } from '../../engine/types.ts';
import { APP } from '../../config.ts';

type Tab = 'bookmarks' | 'missed' | 'facts' | 'darkhorse' | 'notes' | 'flags' | 'unrecognized';
const TABS: { id: Tab; label: string }[] = [
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'missed', label: 'Missed' },
  { id: 'facts', label: 'Facts' },
  { id: 'darkhorse', label: 'Rare answers' },
  { id: 'notes', label: 'My notes' },
  { id: 'flags', label: 'Flagged' },
  { id: 'unrecognized', label: 'Review queue' },
];

interface Item {
  key: string;
  qid?: string;
  title: string;
  sub?: string;
  entry?: NotebookEntry;
  answerIndex?: number;
  date: number;
}

export function NotebookPage({ initialTab }: { initialTab?: string }) {
  const api = useApp();
  const { data, qmap, addNote, updateNote, removeNote, specialtiesInBank } = api;
  const spell = useSpell();
  const start = useStart();
  const confirm = useConfirm();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>((TABS.find((t) => t.id === initialTab)?.id ?? 'bookmarks') as Tab);
  const [search, setSearch] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [newNote, setNewNote] = useState('');

  const items: Item[] = useMemo(() => {
    const nb = data.notebook;
    const fromEntry = (n: NotebookEntry): Item => {
      const q = n.qid ? qmap.get(n.qid) : undefined;
      const ans = q && n.answerIndex != null ? q.answers[n.answerIndex] : undefined;
      return { key: n.id, qid: n.qid, entry: n, answerIndex: n.answerIndex, date: n.createdAt, title: ans ? ans.canonicalAnswer : q ? q.question : n.text ?? n.note ?? '', sub: ans ? q!.question : n.type === 'unrecognized' ? `“${n.text}” for: ${q?.question ?? n.qid}` : n.type === 'flag' ? `${n.reason}${n.note ? `: ${n.note}` : ''}` : undefined };
    };
    switch (tab) {
      case 'bookmarks':
        return nb.filter((n) => n.type === 'bookmark').map(fromEntry);
      case 'facts':
        return nb.filter((n) => n.type === 'fact').map(fromEntry);
      case 'notes':
        return nb.filter((n) => n.type === 'note').map(fromEntry);
      case 'flags':
        return nb.filter((n) => n.type === 'flag').map(fromEntry);
      case 'unrecognized':
        return nb.filter((n) => n.type === 'unrecognized').map(fromEntry);
      case 'missed': {
        const last = new Map<string, { ok: boolean; t: number }>();
        for (const g of data.games) for (const r of g.runs) {
          const t = r.endedAt ?? g.createdAt;
          const prev = last.get(r.qid);
          if (!prev || prev.t < t) last.set(r.qid, { ok: r.status === 'correct', t });
        }
        return [...last.entries()].filter(([, v]) => !v.ok).map(([qid, v]) => ({ key: `m-${qid}`, qid, title: qmap.get(qid)?.question ?? qid, date: v.t }));
      }
      case 'darkhorse':
        return data.games.flatMap((g) => g.runs.filter((r) => r.darkHorse && r.status === 'correct').map((r) => {
          const q = qmap.get(r.qid);
          const a = q && r.answerIndex != null ? q.answers[r.answerIndex] : undefined;
          return { key: `d-${g.id}-${r.qid}`, qid: r.qid, answerIndex: r.answerIndex, title: a?.canonicalAnswer ?? r.answerText ?? '', sub: q?.question, date: r.endedAt ?? g.createdAt };
        }));
    }
  }, [tab, data, qmap]);

  const filtered = items
    .filter((it) => {
      const q = it.qid ? qmap.get(it.qid) : undefined;
      if (specialty && q?.specialty !== specialty) return false;
      if (!search.trim()) return true;
      const hay = `${it.title} ${it.sub ?? ''} ${it.entry?.note ?? ''} ${q?.subspecialty ?? ''} ${q?.tags.join(' ') ?? ''}`.toLowerCase();
      return hay.includes(search.toLowerCase());
    })
    .sort((a, b) => b.date - a.date);

  const exportAs = (fmt: 'md' | 'csv') => {
    const rows = filtered.map((it) => {
      const q = it.qid ? qmap.get(it.qid) : undefined;
      const ans = q && it.answerIndex != null ? q.answers[it.answerIndex] : undefined;
      return { section: TABS.find((t) => t.id === tab)!.label, specialty: q?.specialty ?? '', topic: q?.subspecialty ?? '', question: q?.question ?? '', item: it.title, explanation: ans?.explanation ?? q?.explanation ?? '', note: it.entry?.note ?? '' };
    });
    if (fmt === 'csv') {
      const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
      const head = Object.keys(rows[0] ?? { section: '', specialty: '', topic: '', question: '', item: '', explanation: '', note: '' });
      download(`${APP.storageKey}-notebook-${tab}.csv`, [head.join(','), ...rows.map((r) => head.map((h) => esc((r as any)[h])).join(','))].join('\n'), 'text/csv');
    } else {
      const md = [`# ${APP.name} notebook: ${TABS.find((t) => t.id === tab)!.label}`, '', ...rows.map((r) => `## ${r.item}\n\n*${r.specialty}${r.topic ? ` / ${r.topic}` : ''}*\n\n${r.question && r.question !== r.item ? `**Question:** ${r.question}\n\n` : ''}${r.explanation}\n${r.note ? `\n> ${r.note}\n` : ''}`)].join('\n');
      download(`${APP.storageKey}-notebook-${tab}.md`, md, 'text/markdown');
    }
  };

  const qids = [...new Set(filtered.map((i) => i.qid).filter(Boolean) as string[])];

  return (
    <div>
      <PageHead title="My Notebook" back={null} />
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`chip ${tab === t.id ? 'on' : ''}`} onClick={() => { setTab(t.id); setOpen(null); }}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="row mt">
        <div style={{ position: 'relative', flex: 1 }}>
          <input className="input" placeholder="Search notebook" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search notebook" />
        </div>
        <select className="input select" style={{ width: 'auto', maxWidth: 150 }} value={specialty} onChange={(e) => setSpecialty(e.target.value)} aria-label="Filter by specialty">
          <option value="">All</option>
          {specialtiesInBank.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {tab === 'notes' && (
        <div className="card flat mt stack">
          <textarea className="input" placeholder="Write a personal note…" value={newNote} onChange={(e) => setNewNote(e.target.value)} />
          <button className="btn primary" disabled={!newNote.trim()} onClick={() => { addNote({ type: 'note', note: newNote.trim(), text: newNote.trim().split('\n')[0].slice(0, 80) }); setNewNote(''); }}>Add note</button>
        </div>
      )}

      <div className="row wrap mt">
        <button className="btn sm" disabled={!qids.length} onClick={() => start((a) => launchPractice(a, qids, `Notebook: ${TABS.find((t) => t.id === tab)!.label}`))}><Icon name="play" size={16} /> Practise these ({qids.length})</button>
        <button className="btn sm" disabled={!filtered.length} onClick={() => exportAs('md')}><Icon name="download" size={16} /> Markdown</button>
        <button className="btn sm" disabled={!filtered.length} onClick={() => exportAs('csv')}><Icon name="download" size={16} /> CSV</button>
        {tab === 'unrecognized' && <button className="btn sm" onClick={() => navigate('/bank?tab=queue')}>Open review queue</button>}
      </div>

      <ul className="list card mt" style={{ padding: '0 14px' }}>
        {filtered.length === 0 && <li className="muted small">Nothing here yet.</li>}
        {filtered.map((it) => {
          const q = it.qid ? qmap.get(it.qid) : undefined;
          const expanded = open === it.key;
          return (
            <li key={it.key}>
              <button className="card-link" style={{ background: 'none', border: 'none', padding: 0 }} onClick={() => setOpen(expanded ? null : it.key)} aria-expanded={expanded}>
                <div style={{ fontWeight: 600 }}>{spell(it.title)}</div>
                {it.sub && <div className="small muted">{spell(it.sub)}</div>}
                {q && <div className="tiny faint">{q.specialty} · {q.subspecialty}</div>}
                {it.entry?.status && it.entry.type !== 'note' && <span className={`pill ${it.entry.status === 'open' ? 'warn' : 'green'}`}>{it.entry.status}</span>}
              </button>
              {expanded && (
                <div className="stack small" style={{ marginTop: 8 }}>
                  {q && <QuestionPeek q={q} answerIndex={it.answerIndex} />}
                  {it.entry && (
                    <textarea
                      className="input"
                      defaultValue={it.entry.note ?? ''}
                      placeholder="Add your own note"
                      onBlur={(e) => e.target.value !== (it.entry!.note ?? '') && updateNote(it.entry!.id, { note: e.target.value })}
                    />
                  )}
                  <div className="row wrap">
                    {q && <button className="btn sm" onClick={() => start((a) => launchPractice(a, [q.id], 'Practice'))}>Practise again</button>}
                    {q && !it.entry && tab !== 'darkhorse' && <button className="btn sm" onClick={() => { addNote({ type: 'bookmark', qid: q.id }); toast('Bookmarked'); }}>Bookmark</button>}
                    {it.entry && (it.entry.type === 'flag' || it.entry.type === 'unrecognized') && (
                      <button className="btn sm" onClick={() => updateNote(it.entry!.id, { status: it.entry!.status === 'resolved' ? 'open' : 'resolved' })}>
                        Mark {it.entry.status === 'resolved' ? 'open' : 'resolved'}
                      </button>
                    )}
                    {q && <button className="btn sm" onClick={() => navigate(`/bank/edit/${encodeURIComponent(q.id)}`)}>Edit question</button>}
                    {it.entry && (
                      <button className="btn sm danger" onClick={async () => { if (await confirm({ title: 'Remove this entry?', confirm: 'Remove', danger: true })) removeNote(it.entry!.id); }}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function QuestionPeek({ q, answerIndex }: { q: Question; answerIndex?: number }) {
  const spell = useSpell();
  const a = answerIndex != null ? q.answers[answerIndex] : undefined;
  return (
    <div className="card flat tight">
      <div style={{ fontWeight: 600 }}>{spell(q.question)}</div>
      {a?.explanation && <p style={{ margin: '6px 0 0' }}>{spell(a.explanation)}</p>}
      <p className="muted" style={{ margin: '6px 0 0' }}>{spell(q.explanation)}</p>
      <details className="disclose">
        <summary>Accepted answers ({q.answers.length})</summary>
        <div className="muted">{q.answers.map((x) => `${spell(x.canonicalAnswer)} (${x.points})`).join(' · ')}</div>
      </details>
    </div>
  );
}
