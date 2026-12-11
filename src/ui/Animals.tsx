/**
 * Original bird illustrations, drawn with simple SVG shapes so they stay tiny
 * and crisp. The ladder runs Chicken → Penguin → Ostrich → Swan →
 * Peacock, plus the secret Rare answer (a dodo). Each sits in a round badge.
 */
import React from 'react';
import type { AnimalId, RewardId } from '../engine/scoring.ts';

type ArtId = RewardId;


const BADGE: Record<AnimalId, { bg: string; ring: string }> = {
  chicken: { bg: '#fbefc9', ring: '#ecd38a' },
  kiwi: { bg: '#e4eedb', ring: '#a9c591' },
  ostrich: { bg: '#efe4d3', ring: '#d3b98f' },
  peacock: { bg: '#dff0ea', ring: '#7fb9a5' },
  dodo: { bg: '#1f2433', ring: '#d9a24a' },
  cassowary: { bg: '#fff1c9', ring: '#d9a24a' },
  moa: { bg: '#2b2140', ring: '#e8b968' },
};

const NAMES: Record<AnimalId, string> = {
  chicken: 'Chicken', kiwi: 'Kiwi', ostrich: 'Ostrich', peacock: 'Peacock', dodo: 'Dodo', cassowary: 'Cassowary', moa: 'Moa',
};

function Legs({ xs, top, bottom, color, toe = 6 }: { xs: number[]; top: number; bottom: number; color: string; toe?: number }) {
  return (
    <g stroke={color} strokeWidth="4" strokeLinecap="round" fill="none">
      {xs.map((x) => (
        <g key={x}>
          <path d={`M${x} ${top} L${x} ${bottom}`} />
          <path d={`M${x} ${bottom} l${toe} 0 M${x} ${bottom} l${-toe * 0.6} 0 M${x} ${bottom} l${toe * 0.7} -3`} strokeWidth="3" />
        </g>
      ))}
    </g>
  );
}

function Eye({ x, y, r = 2.8, color = '#1d1d1d' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={color} />
      <circle cx={x + r * 0.35} cy={y - r * 0.35} r={r * 0.32} fill="#fff" />
    </g>
  );
}

function Chicken() {
  return (
    <g>
      <Legs xs={[90, 110]} top={148} bottom={170} color="#e2a43a" />
      <path d="M58 106 C42 92 40 68 50 52 C58 68 66 80 76 92 Z" fill="#e8e2d4" />
      <path d="M50 112 C50 82 80 68 112 72 C132 75 144 92 144 108 C146 134 124 152 96 152 C68 152 50 136 50 112 Z" fill="#fbf8f1" stroke="#e2dccd" strokeWidth="2" />
      <path d="M120 96 C124 78 128 66 138 58 L152 68 C148 84 144 98 140 110 Z" fill="#fbf8f1" />
      <circle cx="140" cy="62" r="17" fill="#fbf8f1" />
      <path d="M126 50 C127 40 134 38 137 46 C139 36 147 36 148 45 C152 37 159 40 156 50 Z" fill="#d6362d" />
      <path d="M150 74 C158 76 160 86 154 90 C148 87 147 80 150 74 Z" fill="#d6362d" />
      <path d="M155 60 L168 66 L155 71 Z" fill="#e7ad3d" />
      <path d="M78 108 C92 94 118 96 124 112 C112 126 90 130 76 122 Z" fill="#ece6d8" />
      <path d="M86 112 C96 106 108 106 116 112 M84 118 C94 114 106 114 114 118" stroke="#d3cbb8" strokeWidth="1.6" fill="none" />
      <Eye x={146} y={59} r={2.8} />
    </g>
  );
}

function Kiwi() {
  return (
    <g>
      <g stroke="#c9a46a" strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M92 146 L88 168 M110 146 L112 168" />
        <path d="M88 168 l-8 2 M88 168 l8 1 M112 168 l-7 2 M112 168 l9 1" strokeWidth="3" />
      </g>
      <path d="M44 118 C44 88 70 72 100 72 C132 72 150 94 148 118 C146 142 124 154 96 154 C66 154 44 142 44 118 Z" fill="#8a6a45" />
      <g stroke="#6e5234" strokeWidth="1.6" strokeLinecap="round" opacity="0.8">
        <path d="M60 104 l6 6 M74 92 l5 7 M90 86 l4 7 M108 86 l3 7 M70 120 l6 6 M86 112 l5 7 M104 106 l4 7 M120 102 l3 7 M64 136 l6 5 M84 132 l5 6 M102 128 l4 7 M120 124 l3 7" />
      </g>
      <path d="M128 96 C134 84 144 80 152 84 C158 88 158 98 152 104 C146 108 138 108 132 106 Z" fill="#8a6a45" />
      <path d="M154 92 C166 104 176 122 182 140" stroke="#e6d2a8" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d="M156 88 l8 -3 M157 94 l9 0" stroke="#4a3a28" strokeWidth="1" />
      <Eye x={146} y={90} r={2.4} />
    </g>
  );
}

function Ostrich() {
  return (
    <g>
      <g stroke="#d9a58a" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M86 120 L80 146 L86 172 M108 120 L114 146 L110 172" />
        <path d="M86 172 l8 0 M110 172 l8 0" strokeWidth="4" />
      </g>
      <path d="M40 96 C36 78 50 70 62 76 C56 66 66 58 78 66 C82 56 98 58 100 68 C118 66 138 78 136 98 C134 118 112 128 86 126 C60 124 44 114 40 96 Z" fill="#2b2622" />
      <path d="M38 92 C30 84 32 72 42 72 C40 64 50 60 56 66 C46 74 44 84 50 94 Z" fill="#f7f3ea" />
      <path d="M124 92 C130 70 136 50 138 30" stroke="#e9c3ae" strokeWidth="9" strokeLinecap="round" fill="none" />
      <ellipse cx="143" cy="26" rx="13" ry="10" fill="#e9c3ae" />
      <path d="M154 24 L170 28 L154 32 Z" fill="#c98d6c" />
      <path d="M134 18 C136 14 140 14 142 16" stroke="#6e5c4f" strokeWidth="2" fill="none" />
      <Eye x={146} y={23} r={3.2} />
    </g>
  );
}

function Peacock() {
  const feathers: React.ReactNode[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (-170 + i * 16) * (Math.PI / 180);
    const x = 92 + Math.cos(a) * 66, y = 120 + Math.sin(a) * 66;
    feathers.push(
      <g key={i}>
        <path d={`M92 120 L${x.toFixed(1)} ${y.toFixed(1)}`} stroke="#3f8f5f" strokeWidth="2" />
        <ellipse cx={x} cy={y} rx="11" ry="13" transform={`rotate(${(a * 180) / Math.PI + 90} ${x} ${y})`} fill="#2f9a6e" />
        <ellipse cx={x} cy={y} rx="7" ry="8.5" transform={`rotate(${(a * 180) / Math.PI + 90} ${x} ${y})`} fill="#e3b341" />
        <circle cx={x} cy={y} r="4.2" fill="#1e5aa8" />
      </g>,
    );
  }
  return (
    <g>
      <path d="M26 120 A66 66 0 0 1 158 120 Z" fill="#1f7a5a" opacity="0.35" />
      {feathers}
      <g stroke="#9a8a7a" strokeWidth="3.5" strokeLinecap="round"><path d="M88 150 L86 170 M100 150 L102 170" /></g>
      <path d="M76 132 C74 112 86 100 98 104 C112 108 116 124 110 140 C104 154 82 154 76 132 Z" fill="#1d5fb0" />
      <path d="M98 108 C104 92 106 80 104 70" stroke="#1d5fb0" strokeWidth="10" strokeLinecap="round" fill="none" />
      <circle cx="106" cy="64" r="10" fill="#1d5fb0" />
      <path d="M100 54 L96 40 M106 53 L106 38 M112 54 L116 40" stroke="#1d5fb0" strokeWidth="1.5" />
      <circle cx="96" cy="39" r="2.6" fill="#2f9a6e" /><circle cx="106" cy="37" r="2.6" fill="#2f9a6e" /><circle cx="116" cy="39" r="2.6" fill="#2f9a6e" />
      <path d="M114 62 L126 66 L114 69 Z" fill="#c9b48a" />
      <path d="M104 60 C107 58 111 59 112 62" stroke="#fff" strokeWidth="2" fill="none" />
      <Eye x={109} y={63} r={2.3} />
    </g>
  );
}

function Dodo() {
  return (
    <g>
      <g fill="#d9a24a" opacity="0.9">
        <circle cx="38" cy="46" r="1.6" /><circle cx="62" cy="28" r="1.1" /><circle cx="30" cy="74" r="1" /><circle cx="170" cy="138" r="1.2" /><circle cx="154" cy="26" r="1" /><circle cx="176" cy="94" r="1.3" />
      </g>
      <g stroke="#d9a24a" strokeWidth="5" strokeLinecap="round" fill="none"><path d="M88 150 L86 170 M110 150 L112 170" /></g>
      <path d="M50 104 C38 96 40 82 52 84 C48 76 58 72 64 80 Z" fill="#f1ead8" />
      <path d="M52 116 C50 88 76 72 104 74 C132 76 146 98 144 122 C142 146 120 158 96 156 C70 154 54 140 52 116 Z" fill="#8a8f9e" />
      <path d="M70 108 C80 96 104 96 114 106 C104 118 84 122 70 116 Z" fill="#6b7080" />
      <path d="M118 86 C118 68 130 54 144 54 C156 54 162 66 158 76 C154 84 144 86 136 92 Z" fill="#8a8f9e" />
      <path d="M150 62 C166 60 180 68 178 80 C176 90 166 88 162 82 C158 76 152 76 148 74 Z" fill="#d9a24a" />
      <path d="M170 82 C172 86 176 86 178 80" stroke="#7a5a1e" strokeWidth="1.6" fill="none" />
      <circle cx="146" cy="66" r="3.4" fill="#f3d27a" />
      <circle cx="146.6" cy="66" r="1.6" fill="#1f2433" />
    </g>
  );
}

function Cassowary() {
  return (
    <g>
      <g fill="#d9a24a" opacity="0.8"><circle cx="34" cy="60" r="1.6" /><circle cx="168" cy="40" r="1.4" /><circle cx="172" cy="120" r="1.2" /><circle cx="28" cy="120" r="1.1" /></g>
      <Legs xs={[88, 112]} top={140} bottom={172} color="#8c8a80" toe={8} />
      {/* Shaggy black body */}
      <path d="M44 118 C40 92 62 74 92 74 C120 74 140 90 142 112 C144 132 128 146 100 148 C72 150 48 140 44 118 Z" fill="#1c1b20" />
      <path d="M48 120 l-6 10 M60 134 l-4 10 M76 142 l-2 10 M92 146 l0 10 M108 146 l2 10 M124 140 l4 9 M136 128 l6 8" stroke="#1c1b20" strokeWidth="4" strokeLinecap="round" />
      <path d="M60 100 C74 90 100 88 116 96" stroke="#3a3842" strokeWidth="2" fill="none" />
      {/* Blue neck and head */}
      <path d="M118 96 C124 80 128 66 130 54" stroke="#2f7fd0" strokeWidth="14" strokeLinecap="round" fill="none" />
      <path d="M126 70 C128 64 130 60 131 56" stroke="#7a4fc0" strokeWidth="6" strokeLinecap="round" fill="none" />
      <circle cx="134" cy="48" r="11" fill="#2f7fd0" />
      {/* Casque */}
      <path d="M126 42 C126 26 134 18 142 20 C146 28 144 38 140 44 Z" fill="#9a6a3a" />
      {/* Red wattles */}
      <path d="M124 74 C118 82 118 92 124 96 C128 90 128 82 124 74 Z" fill="#d6362d" />
      <path d="M130 76 C128 86 130 94 135 96 C137 88 135 80 130 76 Z" fill="#e0524a" />
      <path d="M144 48 L158 52 L144 56 Z" fill="#2a2a2a" />
      <Eye x={138} y={46} r={2.6} color="#7a3b12" />
    </g>
  );
}

function Moa() {
  return (
    <g>
      <g fill="#e8b968" opacity="0.9"><circle cx="40" cy="44" r="1.6" /><circle cx="64" cy="26" r="1.1" /><circle cx="30" cy="96" r="1" /><circle cx="170" cy="132" r="1.2" /><circle cx="160" cy="30" r="1.3" /></g>
      <g stroke="#c9a46a" strokeWidth="7" strokeLinecap="round" fill="none"><path d="M86 146 L82 172 M108 146 L112 172" /></g>
      <path d="M72 172 l14 0 M100 172 l16 0" stroke="#c9a46a" strokeWidth="4" strokeLinecap="round" />
      {/* Big round feathered body, no wings */}
      <path d="M40 118 C38 90 62 76 92 76 C122 76 142 94 140 118 C138 140 118 152 92 152 C62 152 42 140 40 118 Z" fill="#7a5a3a" />
      <path d="M52 110 C62 100 76 98 88 104 M58 126 C70 118 86 118 98 124 M76 140 C88 134 102 134 112 140" stroke="#5e4329" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {/* Long neck and small head */}
      <path d="M122 92 C130 76 132 58 128 44" stroke="#7a5a3a" strokeWidth="13" strokeLinecap="round" fill="none" />
      <circle cx="132" cy="38" r="10" fill="#8a6a46" />
      <path d="M140 36 L156 42 L140 46 Z" fill="#d9c8a0" />
      <Eye x={135} y={35} r={2.3} color="#f3d27a" />
    </g>
  );
}

export function AnimalArt({ id, size = 120, title, className }: { id: ArtId; size?: number; title?: string; className?: string }) {
  const key = ((BADGE as any)[id] ? id : 'chicken') as AnimalId;
  const B = BADGE[key];
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={title ?? NAMES[key]} className={className}>
      <circle cx="100" cy="100" r="96" fill={B.bg} />
      <circle cx="100" cy="100" r="95" fill="none" stroke={B.ring} strokeWidth="2" />
      <ellipse cx="100" cy="172" rx="56" ry="6" fill="#000" opacity={key === 'dodo' || key === 'moa' ? 0.35 : 0.08} />
      {key === 'chicken' && <Chicken />}
      {key === 'kiwi' && <Kiwi />}
      {key === 'ostrich' && <Ostrich />}
      {key === 'peacock' && <Peacock />}
      {key === 'dodo' && <Dodo />}
      {key === 'cassowary' && <Cassowary />}
      {key === 'moa' && <Moa />}
    </svg>
  );
}

/** Small seed glyph used for scores. */
export function Seed({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M12 2.5 C16.5 5.5 18.6 10.5 17.6 15 C16.8 18.8 14.6 21.2 12 21.2 C9.4 21.2 7.2 18.8 6.4 15 C5.4 10.5 7.5 5.5 12 2.5 Z" fill="#e2a83b" stroke="#a8741f" strokeWidth="1.2" />
      <path d="M12 5.5 C10.4 9 10.2 14 12 18.6" stroke="#b98326" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M9.4 8.6 C8.6 10.4 8.5 12.4 8.9 14" stroke="#f6d488" strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
/** Kept for compatibility with older imports. */
export const Carrot = Seed;
