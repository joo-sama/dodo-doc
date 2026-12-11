/**
 * Original bird illustrations, drawn with simple SVG shapes so they stay tiny
 * and crisp. The ladder runs Chicken, Duck, Goose, Swan and Black Swan.
 * The owl is Hoot's logo. Each sits in a round badge.
 */
import React from 'react';
import type { AnimalId, RewardId } from '../engine/scoring.ts';

type ArtId = RewardId;


const BADGE: Record<AnimalId, { bg: string; ring: string }> = {
  chicken: { bg: '#fbefc9', ring: '#ecd38a' },
  duck: { bg: '#e3f0f7', ring: '#9cc3d8' },
  goose: { bg: '#efe9df', ring: '#c9b79c' },
  swan: { bg: '#eaf2fb', ring: '#a9c1de' },
  blackswan: { bg: '#1f2433', ring: '#d9a24a' },
};

const NAMES: Record<AnimalId, string> = {
  chicken: 'Chicken', duck: 'Duck', goose: 'Goose', swan: 'Swan', blackswan: 'Black Swan',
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

/** The owl: Hoot's logo, not one of the score birds. */
function Owl() {
  return (
    <g>
      <g fill="#d9a24a" opacity="0.9">
        <circle cx="38" cy="46" r="1.6" /><circle cx="62" cy="28" r="1.1" /><circle cx="30" cy="84" r="1" /><circle cx="170" cy="128" r="1.2" /><circle cx="154" cy="30" r="1" /><circle cx="172" cy="82" r="1.3" />
      </g>
      {/* Branch */}
      <path d="M40 162 C70 158 130 158 166 164" stroke="#7a5a3a" strokeWidth="6" strokeLinecap="round" fill="none" />
      {/* Ear tufts */}
      <path d="M64 74 L66 40 L88 62 Z" fill="#8b6a4a" />
      <path d="M136 74 L134 40 L112 62 Z" fill="#8b6a4a" />
      {/* Body */}
      <ellipse cx="100" cy="108" rx="46" ry="52" fill="#8b6a4a" />
      {/* Wings */}
      <path d="M56 100 C46 120 52 146 70 156 C66 136 64 118 66 102 Z" fill="#6e5238" />
      <path d="M144 100 C154 120 148 146 130 156 C134 136 136 118 134 102 Z" fill="#6e5238" />
      {/* Belly with chevrons */}
      <ellipse cx="100" cy="128" rx="28" ry="30" fill="#d9c4a0" />
      <g stroke="#a88b63" strokeWidth="2.4" strokeLinecap="round" fill="none">
        <path d="M86 114 l4 4 l4 -4 M106 114 l4 4 l4 -4 M96 128 l4 4 l4 -4 M84 140 l4 4 l4 -4 M108 140 l4 4 l4 -4" />
      </g>
      {/* Facial discs and eyes */}
      <circle cx="82" cy="84" r="19" fill="#f1e3c4" />
      <circle cx="118" cy="84" r="19" fill="#f1e3c4" />
      <circle cx="82" cy="84" r="11" fill="#f3d27a" />
      <circle cx="118" cy="84" r="11" fill="#f3d27a" />
      <circle cx="83" cy="85" r="5.5" fill="#1f2433" />
      <circle cx="117" cy="85" r="5.5" fill="#1f2433" />
      <circle cx="85" cy="82.5" r="1.8" fill="#fff" />
      <circle cx="119" cy="82.5" r="1.8" fill="#fff" />
      {/* Beak */}
      <path d="M95 96 L105 96 L100 108 Z" fill="#d9a24a" />
      {/* Feet */}
      <g stroke="#d9a24a" strokeWidth="3.4" strokeLinecap="round">
        <path d="M86 156 l-4 6 M90 156 l0 7 M94 156 l4 6 M106 156 l-4 6 M110 156 l0 7 M114 156 l4 6" />
      </g>
    </g>
  );
}

function Duck() {
  return (
    <g>
      <path d="M28 150 C60 144 140 144 172 150" stroke="#9cc3d8" strokeWidth="4" strokeLinecap="round" fill="none" />
      <Legs xs={[92, 110]} top={136} bottom={150} color="#e8973a" />
      <path d="M44 112 C34 100 36 92 48 96 Z" fill="#f4f1ea" />
      <ellipse cx="94" cy="118" rx="52" ry="26" fill="#c9b79c" />
      <path d="M118 104 C134 102 146 112 144 126 C136 136 122 134 116 124 Z" fill="#8a5a3c" />
      <path d="M58 112 C72 100 100 100 112 112 C100 124 72 126 58 116 Z" fill="#7b6a55" />
      <path d="M92 110 L108 110 L106 116 L90 116 Z" fill="#3a6fd0" />
      <path d="M124 104 C124 94 128 88 132 84" stroke="#f4f1ea" strokeWidth="14" strokeLinecap="round" fill="none" />
      <path d="M126 96 C126 88 130 82 134 78" stroke="#2f7a4a" strokeWidth="14" strokeLinecap="round" fill="none" />
      <circle cx="138" cy="70" r="18" fill="#2f7a4a" />
      <path d="M150 70 C162 68 172 72 172 77 C166 80 156 80 150 78 Z" fill="#e8b33c" />
      <Eye x={142} y={66} r={2.6} />
    </g>
  );
}

function Goose() {
  return (
    <g>
      <Legs xs={[90, 108]} top={140} bottom={166} color="#e0907a" toe={7} />
      <path d="M40 118 C30 108 32 100 44 102 Z" fill="#7f776b" />
      <ellipse cx="94" cy="122" rx="54" ry="28" fill="#a59c8e" />
      <path d="M90 136 C110 148 140 140 146 124 C140 138 112 144 90 136 Z" fill="#d8d2c6" />
      <path d="M50 116 C64 102 96 100 112 112 C98 128 66 130 50 120 Z" fill="#7f776b" />
      <path d="M62 112 l12 2 M66 118 l14 1 M76 108 l12 3" stroke="#a59c8e" strokeWidth="2" strokeLinecap="round" />
      <path d="M128 112 C130 90 132 70 134 58" stroke="#8f8678" strokeWidth="16" strokeLinecap="round" fill="none" />
      <circle cx="138" cy="52" r="15" fill="#8f8678" />
      <path d="M148 50 C162 48 172 54 170 59 C162 62 154 62 148 58 Z" fill="#e8873a" />
      <Eye x={140} y={48} r={2.5} />
    </g>
  );
}

function SwanShape({ body, wing, bill, knob, eye }: { body: string; wing: string; bill: string; knob: string; eye: string }) {
  return (
    <g>
      <path d="M26 156 C60 150 140 150 174 156" stroke="#9cc3d8" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.8" />
      <path d="M40 126 C34 104 50 92 70 96 C90 100 112 104 128 118 C138 128 136 146 120 150 C96 156 58 154 44 146 C38 140 38 132 40 126 Z" fill={body} />
      <path d="M52 118 C60 102 86 100 104 110 C94 126 72 132 56 128 Z" fill={wing} />
      <path d="M120 122 C108 100 104 80 112 62 C118 48 132 42 140 50 C146 56 144 64 138 66" stroke={body} strokeWidth="13" strokeLinecap="round" fill="none" />
      <circle cx="140" cy="56" r="12" fill={body} />
      <path d="M148 56 C160 58 170 66 170 70 C162 72 154 68 148 64 Z" fill={bill} />
      <path d="M146 52 C150 50 152 54 150 58 C148 58 146 56 146 52 Z" fill={knob} />
      <circle cx="141" cy="54" r="2.3" fill={eye} />
    </g>
  );
}

function Swan() {
  return <SwanShape body="#f7f5ef" wing="#dcd8cc" bill="#e8873a" knob="#1d1d1d" eye="#1d1d1d" />;
}

function BlackSwan() {
  return (
    <g>
      <g fill="#d9a24a" opacity="0.9"><circle cx="38" cy="46" r="1.6" /><circle cx="62" cy="28" r="1.1" /><circle cx="164" cy="30" r="1.2" /><circle cx="176" cy="104" r="1.3" /></g>
      <SwanShape body="#1c1b20" wing="#f3efe6" bill="#d6362d" knob="#f3efe6" eye="#e06a5a" />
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
      <ellipse cx="100" cy="172" rx="56" ry="6" fill="#000" opacity={key === 'blackswan' ? 0.35 : 0.08} />
      {key === 'chicken' && <Chicken />}
      {key === 'duck' && <Duck />}
      {key === 'goose' && <Goose />}
      {key === 'swan' && <Swan />}
      {key === 'blackswan' && <BlackSwan />}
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

/** Hoot's logo: the owl on a night badge. */
export function OwlLogo({ size = 44 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} aria-hidden="true">
      <circle cx="100" cy="100" r="96" fill="#1f2433" />
      <circle cx="100" cy="100" r="95" fill="none" stroke="#d9a24a" strokeWidth="2" />
      <ellipse cx="100" cy="172" rx="56" ry="6" fill="#000" opacity="0.35" />
      <Owl />
    </svg>
  );
}
