import { animalForScore } from '../../engine/scoring.ts';
/** Account (optional login), friends groups and the daily leaderboard. */
import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../AppContext.tsx';
import { useOnline, type BoardRow, type Group } from '../../online/OnlineContext.tsx';
import { PageHead, useConfirm, useToast } from '../components.tsx';
import { navigate } from '../router.ts';
import { Icon } from '../Icons.tsx';
import { AnimalArt } from '../Animals.tsx';
import { ONLINE } from '../../config.ts';
import { addDays, formatDateKey } from '../../engine/dates.ts';
import type { RewardId } from '../../engine/scoring.ts';

const PENDING_JOIN = 'medsafari:pendingJoin';

export function AccountPage() {
  const online = useOnline();
  if (online.status === 'loading') return <div><PageHead title="Account" /><div className="card center muted">Checking login…</div></div>;
  if (online.status === 'in' && online.recovery) return <NewPasswordForm />;
  return online.status === 'in' ? <SignedIn /> : <SignInForm />;
}

function NewPasswordForm() {
  const online = useOnline();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('The two passwords don’t match.'); return; }
    setBusy(true);
    try {
      await online.setNewPassword(password);
      toast('Password updated');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageHead title="Set a new password" />
      <form className="card stack" onSubmit={save}>
        <p className="small">You’re logged in as {online.user?.email}. Choose a new password.</p>
        <label className="field"><span>New password</span>
          <input className="input" type="password" required minLength={6} value={password} autoComplete="new-password" autoFocus onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="field"><span>Confirm new password</span>
          <input className="input" type="password" required minLength={6} value={confirm} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {error && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'One moment…' : 'Save new password'}</button>
      </form>
    </div>
  );
}

function ForgotPassword({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const online = useOnline();
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await online.requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageHead title="Reset your password" />
      {sent ? (
        <div className="card stack">
          <p className="small">If there’s an account for <strong>{email.trim()}</strong>, we’ve sent it a link to reset your password.</p>
          <button className="btn block" onClick={onBack}>Back to log in</button>
        </div>
      ) : (
        <form className="card stack" onSubmit={send}>
          <p className="small">Enter your email and we’ll send you a link to set a new password.</p>
          <label className="field"><span>Email</span>
            <input className="input" type="email" required value={email} autoComplete="email" inputMode="email" autoFocus onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
          <button className="btn primary block" disabled={busy}>{busy ? 'One moment…' : 'Send reset link'}</button>
          <button type="button" className="btn block" onClick={onBack}>Back to log in</button>
        </form>
      )}
    </div>
  );
}

function SignInForm() {
  const online = useOnline();
  const { data } = useApp();
  const toast = useToast();
  const [mode, setMode] = useState<'in' | 'up'>(online.authNotice || location.hash.includes('mode=in') ? 'in' : 'up');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [forgot, setForgot] = useState(false);
  useEffect(() => { if (online.authNotice) setMode('in'); }, [online.authNotice]);
  const games = data.games.length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'up' && !name.trim()) return setError('Pick a name your friends will see.');
    setBusy(true);
    try {
      if (mode === 'up') {
        const r = await online.signUp(email.trim(), password, name);
        if (r.needsConfirm) setSent(true);
        else { toast('Welcome to Fledged!'); navigate('/'); }
      } else {
        await online.signIn(email.trim(), password);
        online.clearAuthNotice();
        toast('Logged in');
        navigate('/');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Waiting for the confirmation link (often opened in the mail app's own browser): keep trying
  // to log in here, so this tab logs in by itself once the email is confirmed.
  useEffect(() => {
    if (!sent) return;
    let stop = false;
    let trying = false;
    const started = Date.now();
    const attempt = () => {
      if (stop || trying || document.visibilityState !== 'visible' || Date.now() - started > 30 * 60_000) return;
      trying = true;
      online.signIn(email.trim(), password).then(
        () => { if (!stop) { stop = true; toast('Email confirmed. You’re logged in'); navigate('/'); } },
        () => {},
      ).finally(() => { trying = false; });
    };
    const id = window.setInterval(attempt, 8000);
    document.addEventListener('visibilitychange', attempt);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener('visibilitychange', attempt); };
  }, [sent]); // eslint-disable-line react-hooks/exhaustive-deps

  if (forgot) return <ForgotPassword initialEmail={email} onBack={() => { setForgot(false); setMode('in'); }} />;

  if (sent) {
    return (
      <div>
        <PageHead title="Check your email" />
        <div className="card stack">
          <p style={{ margin: 0 }}>We sent a confirmation link to <strong>{email}</strong>. Once you’ve tapped it, come back here and you’ll be logged in.</p>
          <button className="btn" onClick={() => { setSent(false); setMode('in'); }}>Back to log in</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHead title={mode === 'up' ? 'Create an account' : 'Log in'} />
      <div className="card stack">
        {online.authNotice && <p role="status" style={{ margin: 0 }}><strong>{online.authNotice}</strong></p>}
        <p className="small muted" style={{ margin: 0 }}>
          An account is optional and free. It keeps your streak, birds and notebook safe across devices and lets you join a friends' leaderboard.
          {games > 0 && ` The ${games} game${games === 1 ? '' : 's'} you've played here as a guest come with you.`}
        </p>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>New account</button>
          <button role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>Log in</button>
        </div>
        <form className="stack" onSubmit={submit}>
          {mode === 'up' && (
            <label className="field"><span>Name shown to friends</span>
              <input className="input" value={name} maxLength={30} autoComplete="nickname" onChange={(e) => setName(e.target.value)} placeholder="e.g. Dr Ada" />
            </label>
          )}
          <label className="field"><span>Email</span>
            <input className="input" type="email" required value={email} autoComplete="email" inputMode="email" onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field"><span>Password</span>
            <input className="input" type="password" required minLength={6} value={password} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="small" role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{error}</p>}
          <button className="btn primary block" disabled={busy}>{busy ? 'One moment…' : mode === 'up' ? 'Create account' : 'Log in'}</button>
          {mode === 'in' && <button type="button" className="link-btn small forgot-link" onClick={() => setForgot(true)}>Forgot password?</button>}
        </form>
        {ONLINE.google && (
          <button className="btn block" disabled={busy} onClick={() => online.signInWithGoogle().catch((e) => setError(e.message))}>Continue with Google</button>
        )}
        <p className="small muted" style={{ margin: 0 }}>Friends only ever see your name and daily scores, never your email.</p>
      </div>
      <button className="btn ghost block mt" onClick={() => navigate('/')}>Keep playing as a guest</button>
    </div>
  );
}

function SignedIn() {
  const online = useOnline();
  const acts = useAccountActions();
  const confirm = useConfirm();
  const toast = useToast();
  const [name, setName] = useState(online.displayName);
  useEffect(() => setName(online.displayName), [online.displayName]);
  const syncText = online.syncing ? 'Syncing…' : online.syncStatus === 'saving' ? 'Saving…' : online.syncStatus === 'error' ? 'Not saved yet. Will retry.' : 'All progress saved';

  return (
    <div>
      <PageHead title="Account" />
      <div className="card stack">
        <div className="spread wrap" style={{ gap: 8 }}>
          <span className="small muted" style={{ overflowWrap: 'anywhere' }}>{online.user?.email}</span>
          <span className={`pill ${online.syncStatus === 'error' ? 'warn' : 'green'}`}>{syncText}</span>
        </div>
        <label className="field"><span>Name shown to friends</span>
          <div className="row">
            <input className="input" style={{ flex: 1 }} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
            <button className="btn" disabled={!name.trim() || name.trim() === online.displayName} onClick={() => online.rename(name).then(() => toast('Name updated')).catch((e) => toast(e.message))}>Save</button>
          </div>
        </label>
      </div>
      <div className="stack mt">
        <button className="btn block" onClick={acts.logOut}>Log out</button>
        <button className="btn danger block" onClick={acts.deleteAccount}>Delete my account</button>
      </div>
    </div>
  );
}

/** #/join/CODE: an invite link. */
export function JoinPage({ code }: { code: string }) {
  const online = useOnline();
  const toast = useToast();
  const [msg, setMsg] = useState('Joining…');
  useEffect(() => {
    if (online.status === 'loading') return;
    if (online.status === 'guest') {
      try { localStorage.setItem(PENDING_JOIN, code); } catch { /* ignore */ }
      toast('Create an account or log in to join your friends.');
      navigate('/account', true);
      return;
    }
    online.joinGroup(code).then((g) => { toast(`You joined ${g.name}`); navigate(`/friends?g=${g.id}`, true); }).catch((e) => setMsg(e.message));
  }, [online.status, code]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div><PageHead title="Join a group" /><div className="card center">{msg}</div></div>;
}

export function FriendsPage({ initialGroup }: { initialGroup?: string }) {
  const online = useOnline();
  const { today } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [gid, setGid] = useState<string | undefined>(initialGroup);
  const [day, setDay] = useState(today);
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [code, setCode] = useState('');

  const load = useCallback(async () => {
    try {
      // Finish an invite link opened before logging in.
      const pending = localStorage.getItem(PENDING_JOIN);
      if (pending) {
        localStorage.removeItem(PENDING_JOIN);
        const g = await online.joinGroup(pending).catch(() => null);
        if (g) { toast(`You joined ${g.name}`); setGid(g.id); }
      }
      const gs = await online.groups();
      setGroups(gs);
      setGid((cur) => (cur && gs.some((g) => g.id === cur) ? cur : gs[0]?.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [online.groups, online.joinGroup]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (online.status === 'in') void load(); }, [online.status, load]);

  useEffect(() => {
    if (!gid) return;
    setRows(null);
    online.board(gid, day).then(setRows).catch((e) => setError(e.message));
  }, [gid, day, online.board, online.submissions]); // eslint-disable-line react-hooks/exhaustive-deps

  if (online.status === 'loading') return <div><PageHead title="Friends" /><div className="card center muted">Loading…</div></div>;
  if (online.status === 'guest') {
    return (
      <div>
        <PageHead title="Friends" />
        <div className="card stack center">
          <Icon name="users" size={36} />
          <p style={{ margin: 0 }}>Make a group, share the invite code and see who scores most on each day's challenge.</p>
          <button className="btn primary block" onClick={() => navigate('/account')}>Create an account or log in</button>
        </div>
      </div>
    );
  }

  const group = groups?.find((g) => g.id === gid);
  const invite = group ? `${location.origin}${location.pathname}#/join/${group.invite_code}` : '';
  const share = async () => {
    const text = `Join my Fledged group "${group!.name}": ${invite} (code ${group!.invite_code})`;
    try {
      if (navigator.share) await navigator.share({ title: 'Fledged', text, url: invite });
      else { await navigator.clipboard.writeText(text); toast('Invite copied'); }
    } catch { /* cancelled */ }
  };
  const mySub = online.submissions[today];

  return (
    <div>
      <PageHead title="Friends" />
      {error && <div className="card small" role="alert" style={{ color: 'var(--danger)', marginBottom: 12 }}>{error}</div>}
      {mySub?.state === 'refused' && day === today && (
        <div className="card small" style={{ marginBottom: 12 }}>Your daily today isn't on the leaderboard: {mySub.message}</div>
      )}

      {groups && groups.length > 0 && (
        <>
          {groups.length > 1 && (
            <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
              {groups.map((g) => <button key={g.id} className={`chip ${g.id === gid ? 'on' : ''}`} aria-pressed={g.id === gid} onClick={() => setGid(g.id)}>{g.name}</button>)}
            </div>
          )}
          {group && (
            <section className="card">
              <div className="spread">
                <strong>{group.name}</strong>
                <span className="row" style={{ gap: 4 }}>
                  <button className="icon-btn" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}><Icon name="back" size={18} /></button>
                  <span className="small">{day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : formatDateKey(day, { day: 'numeric', month: 'short' })}</span>
                  <button className="icon-btn" aria-label="Next day" disabled={day >= today} onClick={() => setDay(addDays(day, 1))} style={{ transform: 'scaleX(-1)' }}><Icon name="back" size={18} /></button>
                </span>
              </div>
              {!rows ? <p className="muted small">Loading…</p> : (
                <ol className="board">
                  {rows.map((r, i) => (
                    <li key={r.user_id} className={r.is_me ? 'me' : ''}>
                      <span className={`rank ${r.score != null ? '' : 'board-rank-blank'}`}>{r.score != null ? i + 1 : ''}</span>
                      <span className="who">
                        <strong>{r.is_me ? 'You' : r.display_name}</strong>
                        <span className="small muted">{r.streak > 0 ? `🔥 ${r.streak} – ` : ''}{r.week_total} this week</span>
                      </span>
                      {r.score != null ? (
                        <span className="row" style={{ gap: 6 }}>
                          {animalForScore(r.score) && <AnimalArt id={animalForScore(r.score)!.id} size={28} />}
                          <span className="score">{r.score}</span>
                        </span>
                      ) : <span className="not-played">Not played</span>}
                    </li>
                  ))}
                </ol>
              )}
              <p className="small muted" style={{ marginBottom: 0 }}>Only each player's first official daily counts. Scores are checked on the server from the answers typed.</p>
            </section>
          )}
          {group && (
            <div className="card stack mt">
              <div className="spread"><span>Invite code</span><span className="invite-code">{group.invite_code}</span></div>
              <button className="btn block" onClick={share}><Icon name="share" size={16} /> Invite friends</button>
              <button className="link-btn danger-text small" style={{ alignSelf: 'center' }} onClick={async () => {
                if (await confirm({ title: `Leave ${group.name}?`, body: 'You can rejoin later with the invite code.', confirm: 'Leave group', danger: true })) {
                  await online.leaveGroup(group.id).catch((e) => toast(e.message));
                  setGid(undefined);
                  void load();
                }
              }}>Leave this group</button>
            </div>
          )}
        </>
      )}
      {groups && groups.length === 0 && <div className="card small muted">You're not in a group yet. Start one and invite your friends, or join one with a code.</div>}

      <div className="section-title">Start or join a group</div>
      <div className="card stack">
        <form className="row" onSubmit={async (e) => {
          e.preventDefault();
          if (!newName.trim()) return;
          try { const g = await online.createGroup(newName); setNewName(''); setGid(g.id); await load(); toast('Group created. Share the invite code!'); } catch (err) { toast((err as Error).message); }
        }}>
          <input className="input" style={{ flex: 1 }} placeholder="Group name" maxLength={40} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button className="btn">Create</button>
        </form>
        <form className="row" onSubmit={async (e) => {
          e.preventDefault();
          if (!code.trim()) return;
          try { const g = await online.joinGroup(code); setCode(''); setGid(g.id); await load(); toast(`You joined ${g.name}`); } catch (err) { toast((err as Error).message); }
        }}>
          <input className="input" style={{ flex: 1, textTransform: 'uppercase' }} placeholder="Invite code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" />
          <button className="btn">Join</button>
        </form>
      </div>
    </div>
  );
}

/** Log out and delete-account flows with their confirm dialogs (used here and in the landing-page footer). */
export function useAccountActions() {
  const online = useOnline();
  const confirm = useConfirm();
  const toast = useToast();
  return {
    logOut: async () => {
      if (await confirm({ title: 'Log out?', body: 'Your progress is saved in your account. This browser goes back to a fresh guest until you log in again.', confirm: 'Log out' })) {
        await online.signOut();
        toast('Logged out');
        navigate('/');
      }
    },
    deleteAccount: async () => {
      if (await confirm({ title: 'Delete your account?', body: 'Deletes your account, your synced progress, your daily scores and any group only you are in. Progress on this device stays here as guest progress. This cannot be undone.', confirm: 'Delete account', danger: true, typeToConfirm: 'DELETE' })) {
        try {
          await online.deleteAccount();
          toast('Account deleted');
          navigate('/');
        } catch (e) {
          toast((e as Error).message);
        }
      }
    },
  };
}
