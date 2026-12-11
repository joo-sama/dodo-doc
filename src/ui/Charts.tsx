/** Small dependency-free SVG charts with hover tooltips and table fallbacks. */
import React, { useState } from 'react';
import { TIERS, type Tier } from '../engine/types.ts';

/** Tier colours match the in-game rarity colours. */
export const TIER_RAMP: Record<Tier, string> = {
  Student: 'var(--tf-Student)',
  Foundation: 'var(--tf-Foundation)',
  Registrar: 'var(--tf-Registrar)',
  Consultant: 'var(--tf-Consultant)',
  Professor: 'var(--tf-Professor)',
};

export function ColumnChart({ data, label, valueLabel }: { data: { key: string; label: string; value: number }[]; label: string; valueLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const W = 320, H = 130, pad = 18;
  const bw = (W - 8) / data.length;
  const gap = data.length > 40 ? 1 : 2;
  return (
    <figure style={{ margin: 0 }}>
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${H + pad}`} width="100%" role="img" aria-label={label} style={{ display: 'block', overflow: 'visible' }}>
          <line x1="0" x2={W} y1={H} y2={H} stroke="var(--line)" />
          <text x="0" y="10" fontSize="9" fill="var(--faint)">{max}</text>
          {data.map((d, i) => {
            const h = (d.value / max) * (H - 16);
            return (
              <g key={d.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)}>
                <rect x={4 + i * bw} y={0} width={bw} height={H} fill="transparent" />
                {d.value > 0 && <rect x={4 + i * bw + gap / 2} y={H - h} width={Math.max(1, bw - gap)} height={h} rx={Math.min(4, bw / 3)} fill={hover === i ? 'var(--green-2)' : 'var(--green)'} />}
              </g>
            );
          })}
          <text x="4" y={H + 13} fontSize="9" fill="var(--faint)">{data[0]?.label}</text>
          <text x={W} y={H + 13} fontSize="9" fill="var(--faint)" textAnchor="end">{data[data.length - 1]?.label}</text>
        </svg>
        {hover != null && data[hover] && (
          <div className="pill" style={{ position: 'absolute', top: -6, left: `${Math.min(80, (hover / data.length) * 100)}%`, background: 'var(--text)', color: 'var(--bg)' }}>
            {data[hover].label}: {data[hover].value} {valueLabel}
          </div>
        )}
      </div>
      <details className="disclose small">
        <summary>Show as table</summary>
        <table className="summary-table">
          <tbody>
            {data.filter((d) => d.value > 0).map((d) => <tr key={d.key}><td>{d.label}</td><td className="num">{d.value}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function TierBar({ tiers, height = 12 }: { tiers: Record<Tier, number>; height?: number }) {
  const total = TIERS.reduce((n, t) => n + tiers[t], 0);
  if (!total) return <div className="bar" style={{ height }} />;
  return (
    <div style={{ display: 'flex', gap: 2, height, borderRadius: 4, overflow: 'hidden' }} role="img" aria-label={TIERS.map((t) => `${t} ${tiers[t]}`).join(', ')}>
      {TIERS.filter((t) => tiers[t] > 0).map((t) => (
        <div key={t} title={`${t}: ${tiers[t]}`} style={{ flex: tiers[t], background: TIER_RAMP[t] }} />
      ))}
    </div>
  );
}

export function TierLegend() {
  return (
    <div className="legend">
      {TIERS.map((t) => <span key={t}><i style={{ background: TIER_RAMP[t] }} />{t}</span>)}
    </div>
  );
}
