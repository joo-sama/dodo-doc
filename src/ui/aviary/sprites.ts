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

const KIWI: SpriteDef = {
  pal: { b: '#8a6a45', d: '#6e5234', c: '#e6d2a8', k: '#2a2018', p: '#c9a46a' },
  body: [
    '................',
    '....bbbbbb......',
    '..bbbbbbbbbb....',
    '.bbbdbbbbdbbbb..',
    '.bbbbbbbbbbbkb..',
    'bbbdbbbbdbbbbbc.',
    'bbbbbbbbbbbbb.cc',
    '.bbbdbbbbbbbb..c',
    '.bdbbbbdbbbbb..c',
    '..bbbbbbbbbd....',
    '....dbbbbb......',
  ],
  legs: [
    ['....p..p........', '...pp.pp........'],
    ['....p...p.......', '...pp...pp......'],
  ],
};

const OSTRICH: SpriteDef = {
  pal: { p: '#e2b8a0', n: '#2b2622', m: '#45403a', w: '#f7f3ea', c: '#c98d6c', k: '#1d1d1d', l: '#d99f86' },
  body: [
    '..........ppp...',
    '..........pkpc..',
    '..........ppp...',
    '...........p....',
    '...........p....',
    '...........p....',
    '...........p....',
    '..........pp....',
    '..........pp....',
    '....nnnnnnnp....',
    '..nnmnnnmnnnn...',
    'wwnnnnnnnnnnnn..',
    'wwwnnmnnnnmnnn..',
    '.wwnnnnnnnnnnn..',
    '...nnnmnnnnnn...',
    '.....nnnnnn.....',
  ],
  legs: [
    ['......l..l......', '......l..l......', '.....l...l......', '.....l....l.....', '.....l....l.....', '....ll...ll.....'],
    ['......l..l......', '......l..l......', '......l...l.....', '.....l....l.....', '....l.....l.....', '...ll....ll.....'],
  ],
};

const PEACOCK_BODY = [
  '..............q.q.....',
  '...............q......',
  '..............uuu.....',
  '..............ukuc....',
  '..............uuu.....',
  '..............uu......',
  '.............uu.......',
  '.............uu.......',
  '...........uuuu.......',
  '..........uuuuuu......',
  '..........uuuvuu......',
  '..........vuuuuu......',
  '...........vuuu.......',
  '............vv........',
];

/** Peacock: the fan is generated (a half-disc with eye spots), then the body drawn over it. */
function peacock(): SpriteDef {
  const W = 22;
  const H = PEACOCK_BODY.length;
  const grid = Array.from({ length: H }, () => Array(W).fill('.'));
  const cx = 11;
  const cy = H - 1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.15);
      if (d <= 10.5 && y >= 2) grid[y][x] = d > 9.5 ? 'G' : 'g';
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.12 + (i * 0.76) / 6);
    const x = Math.round(cx - Math.cos(a) * 8.2);
    const y = Math.round(cy - (Math.sin(a) * 8.2) / 1.15);
    if (grid[y]?.[x]) {
      grid[y][x] = 'e';
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grid[y + dy]?.[x + dx] && grid[y + dy][x + dx] !== '.') grid[y + dy][x + dx] = 'a';
    }
  }
  PEACOCK_BODY.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') grid[y][x] = ch; }));
  return {
    pal: { g: '#2f9a6e', G: '#1f7a5a', e: '#1e5aa8', a: '#e3b341', u: '#1d5fb0', v: '#164a8a', q: '#2f9a6e', c: '#c9b48a', k: '#111' },
    body: grid.map((r) => r.join('')),
    legs: [
      ['...........e..e.......', '..........ee.ee.......'].map((r) => r.replace(/e/g, 'l')),
      ['...........e...e......', '..........ee...ee.....'].map((r) => r.replace(/e/g, 'l')),
    ] as [string[], string[]],
  };
}
const PEACOCK = peacock();
PEACOCK.pal.l = '#9a8a7a';

const DODO: SpriteDef = {
  pal: { g: '#8a8f9e', d: '#6b7080', w: '#f1ead8', y: '#d9a24a', Y: '#b07f2c', k: '#1f2433' },
  body: [
    '..........gggg....',
    '.........gggggg...',
    '.........ggkgggyy.',
    '.........gggggyyyy',
    '..........gggg.YyY',
    '..........ggg.....',
    '....gggggggg......',
    'w.gggggggggggg....',
    'wwggggdddgggggg...',
    'wwgggddddggggggg..',
    '.wggggdddgggggggg.',
    '..gggggggggggggg..',
    '...ggdgggggdggg...',
    '.....gggggggg.....',
  ],
  legs: [
    ['......y...y.......', '.....yy..yy.......'],
    ['......y....y......', '.....yy....yy.....'],
  ],
};

const CASSOWARY: SpriteDef = {
  pal: { c: '#9a6a3a', b: '#2f7fd0', p: '#7a4fc0', r: '#d6362d', k: '#111', n: '#1c1b20', m: '#3a3842', y: '#2a2a2a', l: '#8c8a80' },
  body: [
    '...........cc...',
    '..........ccc...',
    '..........bbbb..',
    '..........bkbyy.',
    '..........bbb...',
    '..........bp....',
    '.........rbp....',
    '.........rbb....',
    '.........rbb....',
    '....nnnnnnbb....',
    '..nnnnnnnnnnn...',
    '.nnnmnnnnnnnnn..',
    'nnnnnnnnmnnnnn..',
    'nnnnnnnnnnnnnn..',
    '.nnmnnnnnnnnn...',
    '.n.nn.nnn.nn....',
  ],
  legs: [
    ['......l..l......', '......l..l......', '......l..l......', '.....ll.ll......'],
    ['......l...l.....', '......l...l.....', '.....l....l.....', '....ll...ll.....'],
  ],
};

const MOA: SpriteDef = {
  pal: { h: '#8a6a46', b: '#7a5a3a', d: '#5e4329', s: '#d9c8a0', k: '#f3d27a', l: '#c9a46a' },
  body: [
    '...........hhh..',
    '..........hhkhss',
    '..........hhhh..',
    '...........bb...',
    '...........bb...',
    '...........bb...',
    '..........bbb...',
    '..........bb....',
    '....bbbbbbbb....',
    '..bbbdbbbbbbbb..',
    '.bbbbbbbbdbbbbb.',
    'bbbdbbbbbbbbbbb.',
    'bbbbbbbdbbbbbbb.',
    '.bbbbbbbbbbdbb..',
    '..bbdbbbbbbbb...',
    '....bbbbbbb.....',
  ],
  legs: [
    ['.....ll..ll.....', '.....ll..ll.....', '.....ll..ll.....', '....lll.lll.....'],
    ['.....ll...ll....', '.....ll...ll....', '....ll....ll....', '...lll...lll....'],
  ],
};

export const SPRITES: Record<AnimalId, SpriteDef> = { chicken: CHICKEN, kiwi: KIWI, ostrich: OSTRICH, peacock: PEACOCK, dodo: DODO, cassowary: CASSOWARY, moa: MOA };

export const HEART = ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];
export const THERMO = ['.w.', 'wrw', 'w.w', 'wrw', 'wrw', 'rrr', 'rrr'];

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
  sick: HTMLCanvasElement[];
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
  const sick = [paint(rows(0), def.pal, false, '#9bb36a'), paint(rows(0), def.pal, true, '#9bb36a')];
  return { w, h: rows(0).length, frames, sick };
}

export function bakeSimple(rows: string[], pal: Record<string, string>): HTMLCanvasElement {
  return paint(rows, pal, false);
}
