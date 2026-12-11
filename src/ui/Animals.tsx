/**
 * Original animal illustrations, drawn with simple SVG shapes so they stay
 * tiny and crisp. Every animal shares one standing profile and gets its own
 * colouring, ears, tail and pattern.
 */
import React, { useId } from 'react';
import type { RewardId } from '../engine/scoring.ts';

interface Look {
  bg: string;
  ring: string;
  body: string;
  head: string;
  mane: string;
  legs: string;
  hoof: string;
  muzzle: string;
  earTip: number; // y of ear tip (lower = longer ears)
  tail: 'full' | 'tuft';
  pattern?: 'zebra' | 'okapi';
  stripe?: string;
  star?: boolean;
}

const LOOKS: Record<RewardId, Look> = {
  mule: { bg: '#efe4d3', ring: '#d8c3a2', body: '#7a5638', head: '#7a5638', mane: '#3f2b1c', legs: '#6c4b31', hoof: '#2c2119', muzzle: '#c9ad8c', earTip: 14, tail: 'tuft' },
  donkey: { bg: '#e7e5df', ring: '#c9c5ba', body: '#8d8a84', head: '#8d8a84', mane: '#4a4743', legs: '#7d7a74', hoof: '#2b2a28', muzzle: '#e8e3d8', earTip: 6, tail: 'tuft' },
  horse: { bg: '#f1e3d1', ring: '#dfc29e', body: '#a4592c', head: '#a4592c', mane: '#3b2216', legs: '#8f4b24', hoof: '#2a1a12', muzzle: '#a4592c', earTip: 24, tail: 'full' },
  okapi: { bg: '#e6dccd', ring: '#c4ae8e', body: '#4b2c22', head: '#c8a47c', mane: '#3a2119', legs: '#f2ece2', hoof: '#2b1c16', muzzle: '#2f1d16', earTip: 20, tail: 'tuft', pattern: 'okapi', stripe: '#3a2119' },
  zebra: { bg: '#e4ebe2', ring: '#b9cbb8', body: '#f7f5ef', head: '#f7f5ef', mane: '#1f1f1f', legs: '#f7f5ef', hoof: '#1f1f1f', muzzle: '#2a2a2a', earTip: 22, tail: 'tuft', pattern: 'zebra', stripe: '#1f1f1f' },
  darkhorse: { bg: '#1f2433', ring: '#d9a24a', body: '#22232b', head: '#22232b', mane: '#0b0b0e', legs: '#1b1c22', hoof: '#000', muzzle: '#2d2e36', earTip: 24, tail: 'full', star: true },
};

const BODY = 'M52 92 C52 80 66 76 84 78 L128 78 C142 78 150 86 150 98 C150 114 142 122 126 122 L78 122 C60 122 52 110 52 92 Z';
const NECK = 'M128 86 L146 42 L166 48 L154 100 Z';
const HEAD = 'M146 40 C150 31 161 29 167 34 L187 58 C191 64 187 71 180 70 L170 69 C165 68 161 63 159 59 Z';
const MUZZLE = 'M176 58 L187 58 C191 64 187 71 180 70 L172 69 Z';
const LEGS: [number, number][] = [[62, 112], [76, 112], [126, 112], [139, 112]];

export function AnimalArt({ id, size = 120, title, className }: { id: RewardId; size?: number; title?: string; className?: string }) {
  const L = LOOKS[id];
  const uid = useId().replace(/:/g, '');
  const clip = `clip-${uid}`;
  const legClip = `leg-${uid}`;
  const rumpClip = `rump-${uid}`;
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={title ?? id} className={className}>
      <defs>
        <clipPath id={clip}>
          <path d={BODY} />
          <path d={NECK} />
          <path d={HEAD} />
          {LEGS.map(([x, y], i) => <rect key={i} x={x} y={y} width="10" height="58" rx="4" />)}
        </clipPath>
        <clipPath id={legClip}>
          {LEGS.map(([x, y], i) => <rect key={i} x={x} y={y + 14} width="10" height="38" />)}
        </clipPath>
        <clipPath id={rumpClip}>
          <path d="M52 92 C52 80 66 76 84 78 L92 78 L92 122 L78 122 C60 122 52 110 52 92 Z" />
        </clipPath>
      </defs>
      <circle cx="100" cy="100" r="96" fill={L.bg} />
      <circle cx="100" cy="100" r="95" fill="none" stroke={L.ring} strokeWidth="2" />
      {L.star && (
        <g fill="#d9a24a" opacity="0.9">
          <circle cx="38" cy="44" r="1.6" /><circle cx="60" cy="28" r="1.1" /><circle cx="30" cy="70" r="1" /><circle cx="168" cy="132" r="1.2" /><circle cx="150" cy="22" r="1" />
        </g>
      )}
      <ellipse cx="102" cy="172" rx="62" ry="6" fill="#000" opacity={id === 'darkhorse' ? 0.35 : 0.08} />
      {/* tail */}
      {L.tail === 'full' ? (
        <path d="M55 86 C38 92 32 114 38 140 C44 134 48 116 58 100 Z" fill={L.mane} />
      ) : (
        <g>
          <path d="M55 88 C46 96 44 108 45 126" stroke={L.body === '#f7f5ef' ? L.mane : L.body} strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M45 122 C41 128 42 136 45 140 C48 136 50 128 47 122 Z" fill={L.mane} />
        </g>
      )}
      {/* legs */}
      {LEGS.map(([x, y], i) => (
        <g key={i}>
          <rect x={x} y={y} width="10" height="58" rx="4" fill={i % 2 ? L.legs : shade(L.legs)} />
          <rect x={x - 0.5} y={y + 52} width="11" height="7" rx="2" fill={L.hoof} />
        </g>
      ))}
      <path d={BODY} fill={L.body} />
      <path d={NECK} fill={L.head === L.body ? L.body : L.body} />
      {/* ears */}
      <path d={`M150 40 L154 ${L.earTip} L161 37 Z`} fill={L.head} stroke={L.mane} strokeWidth="1.2" strokeLinejoin="round" />
      <path d={`M156 38 L161 ${L.earTip + 3} L166 38 Z`} fill={shade(L.head)} />
      <path d={HEAD} fill={L.head} />
      <path d={MUZZLE} fill={L.muzzle} />
      {/* patterns */}
      {L.pattern === 'zebra' && (
        <g clipPath={`url(#${clip})`} fill={L.stripe}>
          {[...Array(13)].map((_, i) => (
            <path key={i} d={`M${48 + i * 9} 70 l6 0 l-10 60 l-5 0 Z`} />
          ))}
          {[...Array(5)].map((_, i) => <rect key={`n${i}`} x="132" y={48 + i * 10} width="40" height="4" transform={`rotate(-28 150 ${50 + i * 10})`} />)}
          {[...Array(6)].map((_, i) => LEGS.map(([x], j) => <rect key={`l${i}-${j}`} x={x} y={128 + i * 7} width="10" height="3" />))}
          <path d={MUZZLE} />
        </g>
      )}
      {L.pattern === 'okapi' && (
        <>
          <g clipPath={`url(#${legClip})`} fill={L.stripe}>
            {[...Array(7)].map((_, i) => LEGS.map(([x], j) => <rect key={`l${i}-${j}`} x={x} y={126 + i * 6} width="10" height="3" />))}
          </g>
          <g clipPath={`url(#${rumpClip})`} fill="#f2ece2">
            {[...Array(4)].map((_, i) => <rect key={i} x="48" y={96 + i * 7} width="46" height="3" rx="1.5" />)}
          </g>
        </>
      )}
      {/* mane */}
      <path d="M146 40 L128 84 L134 86 L151 44 Z" fill={L.mane} />
      {/* eye + nostril */}
      <circle cx="162" cy="45" r="2.3" fill={id === 'darkhorse' ? '#d9a24a' : '#1a1a1a'} />
      <circle cx="182" cy="63" r="1.4" fill="#1a1a1a" opacity="0.6" />
      {L.star && <path d="M158 37 l1.6 3.4 3.7 .4 -2.8 2.5 .8 3.7 -3.3-1.9 -3.3 1.9 .8-3.7 -2.8-2.5 3.7-.4 Z" fill="#fff" />}
      {id === 'donkey' && <path d="M124 80 L128 120 M110 79 L140 82" stroke="#4a4743" strokeWidth="3" opacity="0.5" />}
    </svg>
  );
}

function shade(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = 0.86;
  const r = Math.round(((n >> 16) & 255) * f);
  const g = Math.round(((n >> 8) & 255) * f);
  const b = Math.round((n & 255) * f);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Small carrot glyph used for scores. */
export function Carrot({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M14.5 6.5 C11 5 6 9 4.5 15.5 C3.8 18.6 5.4 20.2 8.5 19.5 C15 18 19 13 17.5 9.5 Z" fill="#d9792c" />
      <path d="M8 13 l2 1 M10 10.5 l2 1 M7 16.5 l2 .8" stroke="#a9551c" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M15.5 7.5 C15 5 16 3 18 2.5 C18 4.5 17.5 6 16.5 7 M16.5 8.3 C18.5 7 20.5 7.3 21.5 8.5 C19.5 9.3 18 9.2 17 8.8" fill="#4f8a5c" />
    </svg>
  );
}
