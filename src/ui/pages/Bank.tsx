import React, { useMemo, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { PageHead, Seg, download, readFile, useConfirm, useToast, useSpell } from '../components.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { BUILT_IN, BUILT_IN_IDS } from '../../data/bank.ts';
import {
  DIFFICULTIES, QUESTION_TYPES, REVIEW_STATUSES, SPECIALTIES, TIERS, TIER_POINTS,
  type Answer, type Question, type ReviewStatus, type Tier,
} from '../../engine/types.ts';
import { validateQuestion } from '../../engine/validate.ts';
import { analyzeImport, type ImportReport } from '../../engine/importer.ts';
import { normalize } from '../../engine/normalize.ts';
import { APP } from '../../config.ts';

export function BankPage({ query }: { query: URLSearchParams }) {
  const api = useApp();
  const { bank, data } = api;
  const spell = useSpell();
  const [tab, setTab] = useState<'questions' | 'queue'>(query.get('tab') === 'queue' ? 'queue' : 'questions');
  const [search, setSearch] = useState('');
  const [spec, setSpec] = useState('');
  const [status, setStatus] = useState('');
  const [limit, setLimit] = useState(50);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const q of bank) if (q.reviewStatus !== 'Disabled') m[q.specialty] = (m[q.specialty] ?? 0) + 1;
    return m;
  }, [bank]);
  const list = useMemo(() => {
    const s = normalize(search);
    return bank
      .filter((q) => (!spec || q.specialty === spec) && (!status || q.reviewStatus === status))
      .filter((q) => !s || normalize(`${q.id} ${q.question} ${q.subspecialty} ${q.tags.join(' ')} ${q.answers.map((a) => a.canonicalAnswer).join(' ')}`).includes(s))
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [bank, search, spec, status]);
  const custom = new Set(data.customQuestions.map((q) => q.id));
  const queue = data.notebook.filter((n) => (n.type === 'unrecognized' || n.type === 'flag') && n.status !== 'resolved' && n.status !== 'dismissed');

  const exportQuestions = () => {
    download(`${APP.storageKey}-questions${spec ? `-${spec.replace(/\W+/g, '-').toLowerCase()}` : ''}-${api.today}.json`, JSON.stringify({ bank: `${APP.name} export${spec ? ` (${spec})` : ''}`, version: 1, questions: list }, null, 1));
  };

  return (
    <div>
      <PageHead title="Question bank" back="/settings" right={<button className="btn sm primary" onClick={() => navigate('/bank/new')}><Icon name="plus" size={16} /> New</button>} />
      <Seg label="Section" value={tab} onChange={setTab} options={[{ value: 'questions', label: `Questions (${bank.length})` }, { value: 'queue', label: `Review queue (${queue.length})` }]} />
      {tab === 'questions' ? (
        <>
          <div className="card flat mt small">
            <strong>{bank.filter((q) => q.reviewStatus !== 'Disabled').length}</strong> active questions · {REVIEW_STATUSES.map((st) => `${st}: ${bank.filter((q) => q.reviewStatus === st).length}`).join(' · ')}
            <details className="disclose">
              <summary>Count by specialty</summary>
              <table className="summary-table"><tbody>
                {SPECIALTIES.map((s) => <tr key={s}><td>{s}</td><td className="num">{counts[s] ?? 0}</td></tr>)}
              </tbody></table>
            </details>
          </div>
          <div className="stack mt">
            <input className="input" placeholder="Search text, id, answer or tag" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search questions" />
            <div className="grid2">
              <select className="input select" value={spec} onChange={(e) => setSpec(e.target.value)} aria-label="Specialty filter">
                <option value="">All specialties</option>
                {SPECIALTIES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <select className="input select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
                <option value="">Any status</option>
                {REVIEW_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="row wrap">
              <button className="btn sm" onClick={exportQuestions}><Icon name="download" size={16} /> Export {list.length} shown</button>
              <button className="btn sm" onClick={() => navigate('/bank/import')}><Icon name="upload" size={16} /> Import</button>
            </div>
          </div>
          <ul className="list card mt" style={{ padding: '0 14px' }}>
            {list.slice(0, limit).map((q) => (
              <li key={q.id}>
                <button className="card-link" style={{ background: 'none', border: 'none', padding: 0 }} onClick={() => navigate(`/bank/edit/${encodeURIComponent(q.id)}`)}>
                  <div className="spread small"><span className="faint mono">{q.id}</span><span className="row" style={{ gap: 4 }}>{custom.has(q.id) && <span className="pill info">{BUILT_IN_IDS.has(q.id) ? 'Edited' : 'Imported'}</span>}<span className={`pill ${q.reviewStatus === 'Reviewed' ? 'green' : q.reviewStatus === 'Disabled' ? 'danger' : q.reviewStatus === 'Needs correction' ? 'warn' : ''}`}>{q.reviewStatus}</span></span></div>
                  <div style={{ fontWeight: 600 }}>{spell(q.question)}</div>
                  <div className="tiny muted">{q.specialty} · {q.subspecialty} · {q.difficulty} · {q.answers.length} answers</div>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="muted small">No questions match.</li>}
          </ul>
          {list.length > limit && <button className="btn block mt" onClick={() => setLimit(limit + 100)}>Show more ({list.length - limit} left)</button>}
        </>
      ) : (
        <ReviewQueue />
      )}
    </div>
  );
}

function ReviewQueue() {
  const { data, qmap, updateNote } = useApp();
  const items = data.notebook.filter((n) => (n.type === 'unrecognized' || n.type === 'flag') && n.status !== 'resolved' && n.status !== 'dismissed');
  return (
    <div className="mt">
      <p className="small muted">Answers you flagged as unrecognised, and questions you flagged. Check a reliable source before adding anything to the bank. Nothing is added automatically.</p>
      <ul className="list card" style={{ padding: '0 14px' }}>
        {items.length === 0 && <li className="muted small">The queue is empty.</li>}
        {items.map((n) => {
          const q = n.qid ? qmap.get(n.qid) : undefined;
          return (
            <li key={n.id} className="stack">
              <div>
                <span className={`pill ${n.type === 'flag' ? 'warn' : 'info'}`}>{n.type === 'flag' ? n.reason ?? 'Flag' : 'Unrecognised answer'}</span>
                {n.type === 'unrecognized' && <strong> “{n.text}”</strong>}
                <div className="small muted">{q?.question ?? n.qid}</div>
                {n.note && <div className="small">{n.note}</div>}
              </div>
              <div className="row wrap">
                {q && n.type === 'unrecognized' && <button className="btn sm primary" onClick={() => navigate(`/bank/edit/${encodeURIComponent(q.id)}?add=${encodeURIComponent(n.text ?? '')}&note=${n.id}`)}>Add as answer or alias…</button>}
                {q && n.type === 'flag' && <button className="btn sm primary" onClick={() => navigate(`/bank/edit/${encodeURIComponent(q.id)}?note=${n.id}`)}>Edit question</button>}
                <button className="btn sm" onClick={() => updateNote(n.id, { status: 'dismissed' })}>Dismiss</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const blankAnswer = (text = ''): Answer => ({ canonicalAnswer: text, aliases: [], tier: 'Registrar', points: 50, darkHorse: false, explanation: '' });

function newQuestion(): Question {
  return {
    id: `USER-${Date.now().toString().slice(-6)}`,
    question: '',
    specialty: 'Internal Medicine',
    subspecialty: '',
    tags: [],
    questionType: 'Aetiology',
    difficulty: 'Intermediate',
    answers: [blankAnswer()],
    incorrectAnswers: [],
    explanation: '',
    references: [],
    reviewStatus: 'Unreviewed',
    lastReviewed: null,
  };
}

export function EditQuestionPage({ id, query }: { id?: string; query: URLSearchParams }) {
  const api = useApp();
  const { qmap, upsertQuestions, removeCustomQuestion, data, updateNote, today } = api;
  const toast = useToast();
  const confirm = useConfirm();
  const original = id ? qmap.get(id) : undefined;
  const add = query.get('add');
  const noteId = query.get('note');
  const [q, setQ] = useState<Question>(() => {
    const base: Question = original ? JSON.parse(JSON.stringify(original)) : newQuestion();
    if (add) base.answers = [...base.answers, blankAnswer(add)];
    return base;
  });
  const [mode, setMode] = useState<'form' | 'json'>('form');
  const [raw, setRaw] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  if (id && !original) return <div className="card mt-lg">Question {id} not found.</div>;

  const upd = (patch: Partial<Question>) => setQ((x) => ({ ...x, ...patch }));
  const updA = (i: number, patch: Partial<Answer>) => setQ((x) => ({ ...x, answers: x.answers.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  const isCustom = data.customQuestions.some((c) => c.id === q.id);

  const save = async () => {
    let candidate = q;
    if (mode === 'json') {
      try {
        candidate = JSON.parse(raw);
      } catch (e) {
        setErrors([`JSON error: ${(e as Error).message}`]);
        return;
      }
    }
    candidate = {
      ...candidate,
      answers: candidate.answers.map((a) => ({ ...a, points: TIER_POINTS[a.tier], darkHorse: a.tier === 'Professor' ? a.darkHorse : false, aliases: a.aliases.filter((s) => s.trim()) })),
      lastReviewed: candidate.reviewStatus === 'Reviewed' && (!original || original.reviewStatus !== 'Reviewed') ? today : candidate.lastReviewed ?? null,
    };
    const issues = validateQuestion(candidate).filter((i) => i.level === 'error');
    if (!original && qmap.has(candidate.id)) issues.push({ id: candidate.id, level: 'error', message: 'id already exists' });
    if (original && candidate.id !== original.id) issues.push({ id: candidate.id, level: 'error', message: 'id cannot be changed' });
    if (issues.length) {
      setErrors(issues.map((i) => i.message));
      return;
    }
    await upsertQuestions([candidate]);
    if (noteId) updateNote(noteId, { status: 'resolved' });
    toast('Question saved');
    navigate('/bank', true);
  };

  return (
    <div>
      <PageHead title={original ? 'Edit question' : 'New question'} back="/bank" />
      <Seg label="Editor" value={mode} onChange={(m) => { if (m === 'json') setRaw(JSON.stringify(q, null, 2)); else { try { setQ(JSON.parse(raw)); } catch { /* keep */ } } setMode(m); }} options={[{ value: 'form', label: 'Form' }, { value: 'json', label: 'JSON' }]} />
      {add && <div className="card flat mt small" style={{ borderColor: 'var(--info)' }}>A new answer “{add}” was added at the bottom. Set its tier and explanation, or delete it and add “{add}” as an alias of an existing answer instead.</div>}
      {mode === 'json' ? (
        <textarea className="textarea mt" style={{ minHeight: 420 }} value={raw} onChange={(e) => setRaw(e.target.value)} aria-label="Question JSON" />
      ) : (
        <div className="stack mt">
          <label className="field"><span>Id</span><input className="input mono" value={q.id} disabled={!!original} onChange={(e) => upd({ id: e.target.value.toUpperCase() })} /></label>
          <label className="field"><span>Question</span><textarea className="input" value={q.question} onChange={(e) => upd({ question: e.target.value })} /></label>
          <div className="grid2">
            <label className="field"><span>Specialty</span><select className="input select" value={q.specialty} onChange={(e) => upd({ specialty: e.target.value as any })}>{SPECIALTIES.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="field"><span>Subspecialty</span><input className="input" value={q.subspecialty} onChange={(e) => upd({ subspecialty: e.target.value })} /></label>
            <label className="field"><span>Type</span><select className="input select" value={q.questionType} onChange={(e) => upd({ questionType: e.target.value as any })}>{QUESTION_TYPES.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="field"><span>Difficulty</span><select className="input select" value={q.difficulty} onChange={(e) => upd({ difficulty: e.target.value as any })}>{DIFFICULTIES.map((s) => <option key={s}>{s}</option>)}</select></label>
          </div>
          <label className="field"><span>Review status</span>
            <select className="input select" value={q.reviewStatus} onChange={(e) => upd({ reviewStatus: e.target.value as ReviewStatus })}>{REVIEW_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
          <label className="field"><span>Tags (comma separated)</span><input className="input" value={q.tags.join(', ')} onChange={(e) => upd({ tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} /></label>
          <label className="field"><span>General explanation</span><textarea className="input" value={q.explanation} onChange={(e) => upd({ explanation: e.target.value })} /></label>
          <label className="field"><span>Hint (Zen Mode)</span><input className="input" value={q.hint ?? ''} onChange={(e) => upd({ hint: e.target.value || undefined })} /></label>

          <div className="section-title">Accepted answers ({q.answers.length})</div>
          {q.answers.map((a, i) => (
            <div key={i} className="card flat stack">
              <div className="spread"><strong className="small">Answer {i + 1}</strong><button className="btn sm danger" onClick={() => setQ((x) => ({ ...x, answers: x.answers.filter((_, j) => j !== i) }))} aria-label={`Delete answer ${i + 1}`}><Icon name="trash" size={16} /></button></div>
              <input className="input" placeholder="Canonical answer" value={a.canonicalAnswer} onChange={(e) => updA(i, { canonicalAnswer: e.target.value })} />
              <input className="input" placeholder="Aliases, comma separated" value={a.aliases.join(', ')} onChange={(e) => updA(i, { aliases: e.target.value.split(',').map((s) => s.trim()) })} />
              <div className="grid2">
                <select className="input select" value={a.tier} onChange={(e) => updA(i, { tier: e.target.value as Tier, points: TIER_POINTS[e.target.value as Tier] })} aria-label="Tier">
                  {TIERS.map((t) => <option key={t} value={t}>{t} ({TIER_POINTS[t]})</option>)}
                </select>
                <label className="row small"><input type="checkbox" checked={a.darkHorse} disabled={a.tier !== 'Professor'} onChange={(e) => updA(i, { darkHorse: e.target.checked })} /> Rare answer ✦</label>
              </div>
              <textarea className="input" placeholder="Explanation" value={a.explanation ?? ''} onChange={(e) => updA(i, { explanation: e.target.value })} />
              {a.darkHorse && <input className="input" placeholder="Why it's rare" value={a.darkHorseNote ?? ''} onChange={(e) => updA(i, { darkHorseNote: e.target.value })} />}
            </div>
          ))}
          <button className="btn" onClick={() => setQ((x) => ({ ...x, answers: [...x.answers, blankAnswer()] }))}><Icon name="plus" size={16} /> Add answer</button>

          <div className="section-title">Common incorrect answers</div>
          {q.incorrectAnswers.map((w, i) => (
            <div key={i} className="card flat stack">
              <div className="row"><input className="input" placeholder="Incorrect answer" value={w.answer} onChange={(e) => upd({ incorrectAnswers: q.incorrectAnswers.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)) })} /><button className="btn sm danger" aria-label="Delete" onClick={() => upd({ incorrectAnswers: q.incorrectAnswers.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button></div>
              <textarea className="input" placeholder="Why it's not accepted" value={w.explanation} onChange={(e) => upd({ incorrectAnswers: q.incorrectAnswers.map((x, j) => (j === i ? { ...x, explanation: e.target.value } : x)) })} />
            </div>
          ))}
          <button className="btn" onClick={() => upd({ incorrectAnswers: [...q.incorrectAnswers, { answer: '', explanation: '' }] })}><Icon name="plus" size={16} /> Add incorrect answer</button>

          <div className="section-title">References</div>
          {q.references.map((r, i) => (
            <div key={i} className="row">
              <input className="input" placeholder="Title" value={r.title} onChange={(e) => upd({ references: q.references.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
              <input className="input" placeholder="URL (optional)" value={r.url ?? ''} onChange={(e) => upd({ references: q.references.map((x, j) => (j === i ? { ...x, url: e.target.value || undefined } : x)) })} />
              <button className="btn sm danger" aria-label="Delete reference" onClick={() => upd({ references: q.references.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
            </div>
          ))}
          <button className="btn" onClick={() => upd({ references: [...q.references, { title: '' }] })}><Icon name="plus" size={16} /> Add reference</button>
        </div>
      )}
      {errors.length > 0 && (
        <div className="card flat mt small" role="alert" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>
          <strong>Can't save yet:</strong>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      <div className="stack mt">
        <button className="btn primary block" onClick={save}>Save question</button>
        {original && q.reviewStatus !== 'Disabled' && <button className="btn block" onClick={() => upd({ reviewStatus: 'Disabled' })}>Mark as disabled (then save)</button>}
        {isCustom && BUILT_IN_IDS.has(q.id) && (
          <button className="btn danger block" onClick={async () => { if (await confirm({ title: 'Revert to the built-in version?', body: 'Your edits to this question will be discarded.', confirm: 'Revert', danger: true })) { await removeCustomQuestion(q.id); navigate('/bank', true); } }}>Revert to built-in version</button>
        )}
        {isCustom && !BUILT_IN_IDS.has(q.id) && (
          <button className="btn danger block" onClick={async () => { if (await confirm({ title: 'Delete this question?', body: 'Games that used it keep their scores.', confirm: 'Delete', danger: true })) { await removeCustomQuestion(q.id); navigate('/bank', true); } }}>Delete imported question</button>
        )}
      </div>
    </div>
  );
}

export function ImportPage() {
  const { bank, upsertQuestions } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [text, setText] = useState('');
  const [report, setReport] = useState<ImportReport | null>(null);
  const [includeUpdates, setIncludeUpdates] = useState(false);

  const analyse = (t: string) => {
    setText(t);
    setReport(analyzeImport(t, bank));
  };

  const doImport = async () => {
    if (!report) return;
    const qs = [...report.toAdd, ...(includeUpdates ? report.toUpdate : [])];
    if (!qs.length) return;
    if (includeUpdates && report.toUpdate.length && !(await confirm({ title: `Overwrite ${report.toUpdate.length} existing question(s)?`, body: 'Existing questions with the same id will be replaced. Your game history is kept.', confirm: 'Overwrite', danger: true }))) return;
    await upsertQuestions(qs);
    toast(`Imported ${qs.length} question${qs.length === 1 ? '' : 's'}`);
    setReport(null);
    setText('');
    navigate('/bank', true);
  };

  return (
    <div>
      <PageHead title="Import questions" back="/bank" />
      <p className="small muted">Upload a JSON file or paste JSON in the format from <code>docs/QUESTION_AUTHORING.md</code>. Everything is checked before anything is saved, and nothing is overwritten unless you choose to.</p>
      <div className="stack">
        <label className="btn block">
          <Icon name="upload" size={18} /> Choose JSON file
          <input type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) analyse(await readFile(f)); e.target.value = ''; }} />
        </label>
        <textarea className="textarea" placeholder='{"questions": [ ... ]}' value={text} onChange={(e) => setText(e.target.value)} aria-label="Paste question JSON" />
        <button className="btn" disabled={!text.trim()} onClick={() => analyse(text)}>Check pasted JSON</button>
      </div>
      {report && (
        <div className="card mt stack small" aria-live="polite">
          {report.parseError ? (
            <p style={{ color: 'var(--danger)', margin: 0 }}>{report.parseError}</p>
          ) : (
            <>
              <h3 style={{ margin: 0 }}>Import check: {report.total} question{report.total === 1 ? '' : 's'} found</h3>
              <div className="grid2">
                <div className="tile"><div className="v">{report.toAdd.length}</div><div className="l">New</div></div>
                <div className="tile"><div className="v">{report.toUpdate.length}</div><div className="l">Would update</div></div>
                <div className="tile"><div className="v">{report.unchanged.length}</div><div className="l">Identical (skip)</div></div>
                <div className="tile"><div className="v">{report.invalidIds.length + report.duplicateIdsInFile.length + report.duplicateTextConflicts.length}</div><div className="l">Rejected</div></div>
              </div>
              {report.invalid.length > 0 && (
                <details className="disclose" open><summary>Problems ({report.invalid.length})</summary>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>{report.invalid.slice(0, 50).map((i, k) => <li key={k}><span className="mono">{i.id}</span>: {i.message}</li>)}</ul>
                </details>
              )}
              {report.duplicateIdsInFile.length > 0 && <p style={{ margin: 0 }}>Duplicate ids inside the file (skipped): {report.duplicateIdsInFile.join(', ')}</p>}
              {report.duplicateTextConflicts.length > 0 && <p style={{ margin: 0 }}>Same question text as an existing question (skipped): {report.duplicateTextConflicts.map((d) => `${d.id} ≈ ${d.existingId}`).join(', ')}</p>}
              {report.warnings.length > 0 && (
                <details className="disclose"><summary>Warnings ({report.warnings.length})</summary>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>{report.warnings.slice(0, 50).map((i, k) => <li key={k}><span className="mono">{i.id}</span>: {i.message}</li>)}</ul>
                </details>
              )}
              {report.toUpdate.length > 0 && (
                <label className="row"><input type="checkbox" checked={includeUpdates} onChange={(e) => setIncludeUpdates(e.target.checked)} /> Also update the {report.toUpdate.length} existing question(s) with the same id</label>
              )}
              <button className="btn primary block" disabled={!report.toAdd.length && !(includeUpdates && report.toUpdate.length)} onClick={doImport}>
                Import {report.toAdd.length + (includeUpdates ? report.toUpdate.length : 0)} question(s)
              </button>
            </>
          )}
        </div>
      )}
      <p className="small muted mt">Tip: ask an AI to "write 20 questions on X in the Dodo Doc format" and paste the whole authoring guide. Imported questions stay <em>Unreviewed</em> until you check them.</p>
    </div>
  );
}
