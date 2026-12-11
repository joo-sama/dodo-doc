import React, { useRef, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { DISCLAIMER, PageHead, Seg, Switch, download, readFile, useConfirm, useToast } from '../components.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { checkBackup } from '../../storage/model.ts';
import { APP } from '../../config.ts';
import { deviceTimezone, DEFAULT_TIMEZONE } from '../../engine/dates.ts';
import { BUILT_IN } from '../../data/bank.ts';
import { useOnline } from '../../online/OnlineContext.tsx';

export function SettingsPage() {
  const api = useApp();
  const { settings: s, updateSettings: set, data, bank, storageKind } = api;
  const confirm = useConfirm();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const dev = deviceTimezone();
  const online = useOnline();

  const exportBackup = () => {
    const b = api.exportBackup();
    download(`${APP.storageKey}-backup-${api.today}.json`, JSON.stringify(b));
    api.markBackedUp();
    toast('Backup downloaded');
  };

  const importBackup = async (file: File) => {
    const check = checkBackup(await readFile(file));
    if (!check.ok) return toast(check.error!);
    const ok = await confirm({
      title: 'Restore this backup?',
      body: (
        <>
          <p>Backup from {new Date(check.summary!.exportedAt).toLocaleString()} with {check.summary!.games} games, {check.summary!.notebook} notebook entries and {check.summary!.customQuestions} custom questions.</p>
          <p><strong>This replaces all progress currently in this browser.</strong> Consider exporting a backup first.</p>
        </>
      ),
      confirm: 'Restore',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    await api.restoreBackup(check.backup!);
    setBusy(false);
    toast('Backup restored');
  };

  return (
    <div>
      <PageHead title="Settings" />

      <div className="section-title" style={{ marginTop: 0 }}>Gameplay</div>
      <div className="card stack">
        <label className="field"><span>Default time per question (practice modes)</span>
          <Seg label="Time" value={s.timeLimit} onChange={(v) => set({ timeLimit: v })} options={[15, 20, 30, 45, 60].map((n) => ({ value: n, label: `${n}s` }))} />
        </label>
        <label className="field"><span>Preferred difficulty</span>
          <Seg label="Difficulty" value={s.difficulty} onChange={(v) => set({ difficulty: v })} options={(['Mixed', 'Basic', 'Intermediate', 'Advanced'] as const).map((d) => ({ value: d, label: d }))} />
        </label>
        <details className="disclose">
          <summary>Preferred specialties ({s.preferredSpecialties.length || 'none'})</summary>
          <div className="row wrap" style={{ gap: 6 }}>
            {api.specialtiesInBank.map((sp) => {
              const on = s.preferredSpecialties.includes(sp);
              return <button key={sp} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set({ preferredSpecialties: on ? s.preferredSpecialties.filter((x) => x !== sp) : [...s.preferredSpecialties, sp] })}>{sp}</button>;
            })}
          </div>
          <p className="small muted">Pre-selected in the Specialty Challenge.</p>
        </details>
        <div>
          <Switch checked={s.allowPause} onChange={(v) => set({ allowPause: v })} label="Allow pausing in practice modes" hint="Never available in the official daily challenge." />
          <Switch checked={s.hints} onChange={(v) => set({ hints: v })} label="Hints in Zen Mode" hint="Answers given after a hint don't count towards achievements." />
        </div>
        <p className="small muted" style={{ margin: 0 }}>The official daily challenge always uses 7 questions and 30 seconds.</p>
      </div>

      <div className="section-title">Appearance</div>
      <div className="card stack">
        <label className="field"><span>Theme</span>
          <Seg label="Theme" value={s.theme} onChange={(v) => set({ theme: v })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </label>
        <label className="field"><span>Text size</span>
          <Seg label="Text size" value={s.textSize} onChange={(v) => set({ textSize: v })} options={[{ value: 'small', label: 'A-' }, { value: 'medium', label: 'A' }, { value: 'large', label: 'A+' }, { value: 'xlarge', label: 'A++' }]} />
        </label>
        <label className="field"><span>Reduce motion</span>
          <Seg label="Reduce motion" value={s.reducedMotion} onChange={(v) => set({ reducedMotion: v })} options={[{ value: 'system', label: 'System' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
        </label>
        <label className="field"><span>Spelling shown</span>
          <Seg label="Spelling" value={s.spelling} onChange={(v) => set({ spelling: v })} options={[{ value: 'british', label: 'British' }, { value: 'american', label: 'American' }]} />
        </label>
        <p className="small muted" style={{ margin: 0 }}>Both spellings are always accepted as answers.</p>
      </div>

      <div className="section-title">Sound</div>
      <div className="card" style={{ padding: '2px 16px' }}>
        <Switch checked={s.sound.muted} onChange={(v) => set({ sound: { ...s.sound, muted: v } })} label="Mute all sounds" />
        <Switch checked={s.sound.correct} onChange={(v) => set({ sound: { ...s.sound, correct: v } })} label="Correct answer" />
        <Switch checked={s.sound.incorrect} onChange={(v) => set({ sound: { ...s.sound, incorrect: v } })} label="Incorrect answer" />
        <Switch checked={s.sound.countdown} onChange={(v) => set({ sound: { ...s.sound, countdown: v } })} label="Five-second warning" />
        <Switch checked={s.sound.reward} onChange={(v) => set({ sound: { ...s.sound, reward: v } })} label="Reward" />
      </div>

      <div className="section-title">Daily challenge timezone</div>
      <div className="card stack">
        <select className="input select" value={s.timezone} onChange={(e) => set({ timezone: e.target.value })} aria-label="Timezone">
          {[...new Set([DEFAULT_TIMEZONE, dev, s.timezone, 'UTC', 'Europe/London', 'America/New_York', 'Africa/Accra', 'Africa/Nairobi', 'Africa/Johannesburg', 'Asia/Dubai'])].map((tz) => (
            <option key={tz} value={tz}>{tz}{tz === DEFAULT_TIMEZONE ? ' (default)' : ''}{tz === dev ? ' (this device)' : ''}</option>
          ))}
        </select>
        <p className="small muted" style={{ margin: 0 }}>The day's questions change at midnight in this timezone. A game you start before midnight keeps its date.</p>
      </div>

      <div className="section-title">Your data</div>
      <div className="card stack">
        <p className="small muted" style={{ margin: 0 }}>
          {online.status === 'in'
            ? `Progress is saved in this browser and synced to your account (${online.user?.email}).`
            : `Playing as a guest: progress is saved only in this browser (${storageKind === 'indexeddb' ? 'IndexedDB' : 'local storage'}). Log in to keep it safe across devices, or download a backup now and then.`}
          {data.meta.lastBackupAt ? ` Last backup: ${new Date(data.meta.lastBackupAt).toLocaleDateString()}.` : ' No backup yet.'}
        </p>
        <button className="btn block" onClick={() => navigate('/account')}><Icon name="user" size={18} /> {online.status === 'in' ? 'Account' : 'Log in or create an account'}</button>
        <div className="grid2">
          <button className="btn" onClick={exportBackup}><Icon name="download" size={18} /> Export backup</button>
          <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="upload" size={18} /> Import backup</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importBackup(f); e.target.value = ''; }} />
      </div>

      <div className="section-title">Question bank</div>
      <div className="card stack">
        <p className="small muted" style={{ margin: 0 }}>{bank.length} questions ({BUILT_IN.questions.length} built-in, {data.customQuestions.length} added or edited by you).</p>
        <button className="btn block" onClick={() => navigate('/bank')}><Icon name="database" size={18} /> Manage question bank</button>
        <div className="grid2">
          <button className="btn" onClick={() => navigate('/bank/import')}><Icon name="upload" size={18} /> Import questions</button>
          <button className="btn" onClick={() => navigate('/bank?export=1')}><Icon name="download" size={18} /> Export questions</button>
        </div>
      </div>

      <div className="section-title">Reset</div>
      <div className="card stack">
        <button
          className="btn danger"
          onClick={async () => {
            if (await confirm({ title: 'Reset practice statistics?', body: 'Deletes every game except official daily challenges. Notebook, settings and questions are kept.', confirm: 'Reset practice', danger: true, typeToConfirm: 'RESET' })) {
              await api.resetPractice();
              toast('Practice statistics reset');
            }
          }}
        >
          Reset practice statistics
        </button>
        <button
          className="btn danger"
          onClick={async () => {
            if (await confirm({ title: 'Reset ALL progress?', body: online.status === 'in' ? 'Deletes all games, streaks, birds, notebook entries and your imported or edited questions, here AND in your account. Leaderboard scores already posted stay. This cannot be undone. Export a backup first.' : 'Deletes all games, streaks, birds, notebook entries and your imported or edited questions. This cannot be undone. Export a backup first.', confirm: 'Delete everything', danger: true, typeToConfirm: 'DELETE' })) {
              await api.resetAll();
              toast('All progress deleted');
            }
          }}
        >
          Reset all progress
        </button>
      </div>

      <div className="section-title">About</div>
      <div className="card small">
        <p><strong>{APP.name}</strong> v{APP.version}. Free, with no ads or tracking. Play as a guest and everything stays on this device; log in and it is also kept in your account so you can play on any device and with friends.</p>
        <p className="muted">Questions are original and were drafted with AI assistance. They are marked <em>Unreviewed</em> until you check them. Flag anything doubtful.</p>
        <p className="muted" style={{ marginBottom: 0 }}>{DISCLAIMER}</p>
      </div>
    </div>
  );
}
