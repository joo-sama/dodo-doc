/** Shared presentational components. */
import { TIER_LABELS } from '../engine/types.ts';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Icon } from './Icons.tsx';
import { Carrot } from './Animals.tsx';
import { goBack } from './router.ts';
import type { Tier } from '../engine/types.ts';
import { useApp } from './AppContext.tsx';
import { displaySpelling } from './spelling.ts';

export function PageHead({ title, back = '/', right }: { title: string; back?: string | null; right?: React.ReactNode }) {
  return (
    <div className="page-head">
      {back !== null && (
        <button className="icon-btn" onClick={() => goBack(back)} aria-label="Back">
          <Icon name="back" />
        </button>
      )}
      <h1 style={{ flex: 1, marginLeft: back === null ? 8 : 0 }}>{title}</h1>
      {right}
    </div>
  );
}

export function CarrotCount({ n, size = 16, label = true }: { n: number; size?: number; label?: boolean }) {
  return (
    <span className="carrots" aria-label={label ? `${n} seeds` : undefined}>
      <Carrot size={size} />
      {n}
    </span>
  );
}

export function TierBadge({ tier }: { tier: Tier }) {
  return <span className={`tier tier-${tier}`}>{TIER_LABELS[tier]}</span>;
}

/** Text in the player's preferred spelling. */
export function T({ children }: { children: string }) {
  const { settings } = useApp();
  return <>{displaySpelling(children, settings.spelling)}</>;
}

export function useSpell() {
  const { settings } = useApp();
  return useCallback((s: string) => displaySpelling(s, settings.spelling), [settings.spelling]);
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="switch-row">
      <span>
        <span style={{ display: 'block', fontWeight: 600 }}>{label}</span>
        {hint && <span className="small muted">{hint}</span>}
      </span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
        <span />
      </span>
    </label>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)} type="button">
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the latest onClose without re-running the focus effect: re-focusing the
  // dialog on every keystroke closed the phone keyboard while typing.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="spread" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface ConfirmOpts {
  title: string;
  body?: React.ReactNode;
  confirm?: string;
  danger?: boolean;
  /** Require typing this word to confirm. */
  typeToConfirm?: string;
}

const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
const ToastCtx = createContext<(msg: string) => void>(() => {});

export function useConfirm() {
  return useContext(ConfirmCtx);
}
export function useToast() {
  return useContext(ToastCtx);
}

export function OverlayProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number>();
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => { setTyped(''); setState({ ...o, resolve }); }), []);
  const showToast = useCallback((m: string) => {
    setToast(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  const blocked = !!state?.typeToConfirm && typed.trim().toUpperCase() !== state.typeToConfirm.toUpperCase();
  return (
    <ConfirmCtx.Provider value={confirm}>
      <ToastCtx.Provider value={showToast}>
        {children}
        <Modal open={!!state} onClose={() => close(false)} title={state?.title ?? ''}>
          <div className="stack">
            {state?.body && <div className="muted">{state.body}</div>}
            {state?.typeToConfirm && (
              <label className="field">
                <span>Type {state.typeToConfirm} to confirm</span>
                <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" />
              </label>
            )}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => close(false)}>Cancel</button>
              <button className={`btn ${state?.danger ? 'danger solid' : 'primary'}`} disabled={blocked} onClick={() => close(true)}>
                {state?.confirm ?? 'Confirm'}
              </button>
            </div>
          </div>
        </Modal>
        {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
      </ToastCtx.Provider>
    </ConfirmCtx.Provider>
  );
}

export function download(filename: string, text: string, type = 'application/json') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

export function fmtMs(ms: number | null | undefined): string {
  if (ms == null) return '–';
  return `${(ms / 1000).toFixed(1)}s`;
}

export function fmtDuration(ms: number): string {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

export const ABOUT =
  'Fledged is a free daily quiz for anyone who works or studies in healthcare. There are no adverts and nothing tracks you. AI helped write the questions, so a few may be wrong: if one looks off, flag it from the question’s review page.';

export const DISCLAIMER =
  'Fledged is a game for fun and revision. Answers and explanations can be incomplete or out of date, so check current guidelines and use your own clinical judgement before acting on anything you read here.';
