/**
 * Original pixel sprites for the home-screen aviary. Each bird is a grid of
 * palette characters ('.' = transparent), facing right, plus two leg frames
 * for a simple walk cycle. Drawn once to offscreen canvases.
 */
import type { AnimalId } from '../../engine/scoring.ts';

export interface SpriteDef {
  pal: Record<string, string>;
  body: string[];
  legs: [string[], string[]];
}

const CHICKEN: SpriteDef = {
  pal: { w: '#fbf8f1', s: '#e3dccb', r: '#d6362d', y: '#e7ad3d', k: '#2a2018', o: '#e2a43a' },
  body: [
    '...........rr...',
    '..........rrr...',
    '.........wwww...',
    '.........wwkwy..',
    '.........wwwwyy.',
    '..........wwr...',
    '..w.......www...',
    '.ww......wwww...',
    '.wwww..wwwwww...',
    '.wwwwwwwwwwww...',
    '..wwwwssswwww...',
    '..wwwwwsswwww...',
    '...sswwwwwwss...',
    '.....ssssss.....',
  ],
  legs: [
    ['......o..o......', '......o..o......', '.....oo.oo......'],
    ['......o...o.....', '.....o....o.....', '.....oo...oo....'],
  ],
};

const DUCK: SpriteDef = {
  pal: { g: '#2f7a4a', y: '#e8b33c', w: '#f4f1ea', b: '#c9b79c', d: '#7b6a55', s: '#3a6fd0', c: '#8a5a3c', k: '#111' },
  body: [
    '...........ggg..',
    '..........ggggg.',
    '..........ggkgyy',
    '..........gggg..',
    '...........ww...',
    '.....bbbbbbcc...',
    'w..bbbbbbbbccc..',
    'wwbbddddsbbccc..',
    '.bbbddddsbbbcc..',
    '..bbbbbbbbbbb...',
    '....bbbbbbbb....',
  ],
  legs: [
    ['......y..y......', '.....yy.yy......'],
    ['......y...y.....', '.....yy..yy.....'],
  ],
};

const GOOSE: SpriteDef = {
  pal: { n: '#8f8678', o: '#e8873a', b: '#a59c8e', d: '#7f776b', l: '#d8d2c6', k: '#111', p: '#e0907a' },
  body: [
    '...........nnn..',
    '..........nnknoo',
    '..........nnnnoo',
    '..........nnn...',
    '..........nnn...',
    '.........nnn....',
    '....bbbbbbnn....',
    '..bbbbbbbbbbl...',
    '.ddddddbbbbbll..',
    '..ddddddbbblll..',
    '...bbbbbbllll...',
    '.....llllll.....',
  ],
  legs: [
    ['......p..p......', '.....pp.pp......'],
    ['......p...p.....', '.....pp..pp.....'],
  ],
};

const SWAN_BODY = [
  '............ww....',
  '...........wwkoo..',
  '...........www.o..',
  '...........ww.....',
  '...........ww.....',
  '............ww....',
  '............ww....',
  '...www.....ww.....',
  '..wwwwwwwwwww.....',
  '.wwsswwwwwwww.....',
  'wwwssswwwwwww.....',
  '.wwwwwwwwwwww.....',
  '..wwwwwwwwww......',
];
const SWAN_LEGS: [string[], string[]] = [
  ['.....l....l.......', '....ll...ll.......'],
  ['.....l.....l......', '....ll....ll......'],
];

const SWAN: SpriteDef = {
  pal: { w: '#f7f5ef', s: '#dcd8cc', o: '#e8873a', k: '#111', l: '#3a3a3a' },
  body: SWAN_BODY,
  legs: SWAN_LEGS,
};

const BLACK_SWAN: SpriteDef = {
  pal: { w: '#1c1b20', s: '#f3efe6', o: '#d6362d', k: '#f3e9e0', l: '#3a3a3a' },
  body: SWAN_BODY,
  legs: SWAN_LEGS,
};

export const SPRITES: Record<AnimalId, SpriteDef> = { chicken: CHICKEN, duck: DUCK, goose: GOOSE, swan: SWAN, blackswan: BLACK_SWAN };

export const HEART = ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];

function mix(hex: string, to: string, t: number): string {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

export interface BakedSprite {
  w: number;
  h: number;
  /** [frame][flipped] canvases: frame 0/1 = walk cycle. */
  frames: HTMLCanvasElement[][];
}

function paint(rows: string[], pal: Record<string, string>, flip: boolean, tint?: string): HTMLCanvasElement {
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = rows.length;
  const g = c.getContext('2d')!;
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const col = pal[ch];
      if (!col || ch === '.') return;
      g.fillStyle = tint && ch !== 'k' ? mix(col, tint, 0.45) : col;
      g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
    });
  });
  return c;
}

export function bake(def: SpriteDef): BakedSprite {
  const w = Math.max(...def.body.map((r) => r.length));
  const pad = (r: string) => r.padEnd(w, '.');
  const rows = (i: 0 | 1) => [...def.body.map(pad), ...def.legs[i].map(pad)];
  const frames = [0, 1].map((i) => [paint(rows(i as 0 | 1), def.pal, false), paint(rows(i as 0 | 1), def.pal, true)]);
  return { w, h: rows(0).length, frames };
}

export function bakeSimple(rows: string[], pal: Record<string, string>): HTMLCanvasElement {
  return paint(rows, pal, false);
}
