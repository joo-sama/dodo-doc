import { SendFeedback } from '../SendFeedback.tsx';
import React, { useRef, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { Seg, Switch, download, readFile, useConfirm, useToast } from '../components.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { checkBackup } from '../../storage/model.ts';
import { APP } from '../../config.ts';
import { useOnline } from '../../online/OnlineContext.tsx';
import { useAccountActions } from './Account.tsx';

/** Appearance, sound, backup and reset: shown in the settings part of My aviary. */
export function SettingsBody() {
  const api = useApp();
  const { settings: s, updateSettings: set, data, storageKind } = api;
  const confirm = useConfirm();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();
  const acts = useAccountActions();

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
          <p>Backup from {new Date(check.summary!.exportedAt).toLocaleString()} with {check.summary!.games} games.</p>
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
      <div className="card stack">
        <label className="field"><span>Appearance</span>
          <Seg label="Appearance" value={s.theme} onChange={(v) => set({ theme: v, themeChosen: true })} options={[{ value: 'system', label: 'Automatic' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </label>
        <p className="small muted" style={{ margin: 0 }}>Automatic follows your phone.</p>
      </div>

      <div className="card stack mt">
        <Switch checked={!s.sound.muted} onChange={(v) => set({ sound: { ...s.sound, muted: !v, correct: true, incorrect: true, countdown: true, reward: true } })} label="Sound effects" hint="Little chimes for answers, the last five seconds and new birds." />
      </div>

      <div className="section-title">Your data</div>
      <div className="card stack">
        <p className="small muted" style={{ margin: 0 }}>
          {online.status === 'in'
            ? `Progress is saved in this browser and synced to your account (${online.user?.email}).`
            : `Playing as a guest: progress is saved only in this browser (${storageKind === 'indexeddb' ? 'IndexedDB' : 'local storage'}). Log in to keep it safe across devices, or download a backup now and then.`}
          {data.meta.lastBackupAt ? ` Last backup: ${new Date(data.meta.lastBackupAt).toLocaleDateString()}.` : ' No backup yet.'}
        </p>
        <div className="grid2">
          <button className="btn block" onClick={exportBackup}><Icon name="download" size={16} /> Back up</button>
          <button className="btn block" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="upload" size={16} /> Restore</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importBackup(f); e.target.value = ''; }} />
      </div>

      <div className="section-title">Feedback</div>
      <div className="card stack">
        <p className="small muted" style={{ margin: 0 }}>Found a bug, or have an idea? Tell us. To report a problem with one question, use “Flag an issue” on that question’s review page instead.</p>
        <SendFeedback className="btn block" label="Send feedback" />
      </div>

      <div className="section-title">Privacy</div>
      <details className="card privacy">
        <summary><strong>How Fledged uses your data</strong></summary>
        <ul className="small">
          <li><strong>As a guest</strong>, your games stay on this device. We don’t receive them.</li>
          <li><strong>With an account</strong>, we store your email, the name you choose, and your games, streaks, birds and settings, so they follow you across devices. Friends in your groups see only your name and daily scores, never your email.</li>
          <li><strong>Answers not on our sheet:</strong> when an answer isn’t recognised, we save just the words typed and the question, with no name or account attached, so we can add missing answers.</li>
          <li><strong>Feedback and flags</strong> store what you write, plus your email only if you add it for a reply.</li>
          <li><strong>No tracking.</strong> No adverts, no analytics and no tracking cookies. Your browser’s storage is used only to keep you logged in and save your progress, so there’s nothing to accept.</li>
          <li><strong>Where it’s kept:</strong> our database is on Supabase servers in London. The site is hosted by Netlify, and account emails are sent by Brevo.</li>
          <li>We never sell or share your data.</li>
          <li><strong>To delete everything</strong>, log in and go to Account, then Delete my account. Questions? Use Send feedback above.</li>
        </ul>
      </details>

      <div className="section-title">Danger zone</div>
      <div className="card stack">
        <button
          className="btn danger block"
          onClick={async () => {
            if (await confirm({ title: 'Reset practice statistics?', body: 'Deletes every game except official daily challenges. Your daily results, birds and settings are kept.', confirm: 'Reset practice', danger: true, typeToConfirm: 'RESET' })) {
              await api.resetPractice();
              toast('Practice statistics reset');
            }
          }}
        >
          Reset practice statistics
        </button>
        <button
          className="btn danger block"
          onClick={async () => {
            if (await confirm({ title: 'Reset ALL progress?', body: online.status === 'in' ? 'Deletes all games, streaks, birds and saved data, here AND in your account. Leaderboard scores already posted stay. This cannot be undone. Export a backup first.' : 'Deletes all games, streaks, birds, notebook entries and your imported or edited questions. This cannot be undone. Export a backup first.', confirm: 'Delete everything', danger: true, typeToConfirm: 'DELETE' })) {
              await api.resetAll();
              toast('All progress deleted');
            }
          }}
        >
          Reset all progress
        </button>
        {online.status === 'in' && <button className="btn danger block" onClick={acts.deleteAccount}>Delete account</button>}
      </div>

    </div>
  );
}
