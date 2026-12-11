/**
 * The home-screen aviary: a small pixel-art yard with every bird you've
 * earned. Tap the grass to scatter seeds — the nearest bird walks over,
 * pecks and shows a heart. Birds otherwise stay put.
 */
import React, { useEffect, useRef } from 'react';
import type { AnimalId } from '../../engine/scoring.ts';
import { mulberry32 } from '../../engine/random.ts';
import { SPRITES, HEART, bake, bakeSimple, type BakedSprite } from './sprites.ts';

const W = 192;
const H = 108;
const GROUND_TOP = 56;
const POND = { cx: 162, cy: 88, rx: 22, ry: 8 };

/** Where each bird in a field stands (feet position), in the order birds arrive. */
export const SLOTS: [number, number][] = [
  [44, 98], [84, 92], [112, 74], [66, 76], [130, 102],
  [22, 92], [100, 106], [148, 68], [86, 66], [62, 106],
  [40, 80], [124, 88],
];
/** The most birds one field holds before a new field opens. */
export const FIELD_CAPACITY = 8;

export interface FieldBird { key: string; id: AnimalId }
const SPEED: Record<AnimalId, number> = { chicken: 26, duck: 22, goose: 26, swan: 18, blackswan: 18 };

interface Bird {
  key: string;
  id: AnimalId;
  x: number;
  y: number;
  facing: 1 | -1;
  state: 'idle' | 'walk' | 'peck';
  tx: number;
  ty: number;
  t: number;
  frame: 0 | 1;
  frameT: number;
  turnAt: number;
  seedKey?: number;
}

interface Seed { key: number; x: number; y: number; t: number }
interface Heart { x: number; y: number; t: number }

export interface AviarySceneProps {
  birds: FieldBird[];
  /** Key of the bird that is unwell, if it is in this field. */
  onFed: () => void;
  /** Change this number to make the given bird celebrate (e.g. when it arrives). */
  celebrate?: { key: string; n: number } | null;
  reducedMotion?: boolean;
}

type World = { id: string; birds: Bird[]; seeds: Seed[]; hearts: Heart[]; seedKey: number; clock: number; wall: number };
/** Field state kept across screens, keyed by the field's first bird. */
const WORLDS = new Map<string, World>();

export function AviaryScene({ birds, onFed, celebrate, reducedMotion }: AviarySceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const props = useRef({ onFed, reducedMotion });
  props.current = { onFed, reducedMotion };
  const world = useRef<World | null>(null);
  const baked = useRef<Partial<Record<AnimalId, BakedSprite>>>({});

  // The field lives on between screens: leaving and coming back picks up where the birds were.
  const fieldId = birds[0]?.key ?? 'empty';
  if (!world.current || world.current.id !== fieldId) {
    world.current = WORLDS.get(fieldId) ?? { id: fieldId, birds: [], seeds: [], hearts: [], seedKey: 0, clock: 0, wall: Date.now() };
    WORLDS.set(fieldId, world.current);
  }
  const w = world.current;
  const ownedKey = birds.map((b) => b.key + b.id).join(',');
  useEffect(() => {
    const keep = new Map(w.birds.map((b) => [b.key, b]));
    w.birds = birds.map(({ key, id }, i) => keep.get(key) ?? {
      key, id, x: SLOTS[i % SLOTS.length][0], y: SLOTS[i % SLOTS.length][1], facing: i % 2 ? -1 : 1, state: 'idle', tx: 0, ty: 0, t: 0, frame: 0, frameT: 0, turnAt: 3 + i * 1.7,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownedKey]);

  useEffect(() => {
    if (!celebrate) return;
    const b = w.birds.find((x) => x.key === celebrate.key);
    if (b) for (let i = 0; i < 3; i++) w.hearts.push({ x: b.x + (i - 1) * 7, y: b.y - spriteOf(b.id).h - 2, t: -i * 0.25 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrate?.n]);

  function spriteOf(id: AnimalId): BakedSprite {
    return (baked.current[id] ??= bake(SPRITES[id]));
  }

  useEffect(() => {
    const cv = canvasRef.current!;
    const g = cv.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    const heart = bakeSimple(HEART, { r: '#e0475b' });
    const bg = drawBackground();
    let last = performance.now();
    let raf = 0;

    const update = (dt: number) => {
      w.clock += dt;
      w.wall = Date.now();
      const clock = w.clock;
      const { reducedMotion: rm } = props.current;

      // Update birds.
      for (const b of w.birds) {
        if (b.state === 'walk') {
          const dx = b.tx - b.x;
          const dy = b.ty - b.y;
          const d = Math.hypot(dx, dy);
          const step = SPEED[b.id] * dt;
          if (d <= step) {
            b.x = b.tx; b.y = b.ty; b.state = 'peck'; b.t = 0;
          } else {
            b.x += (dx / d) * step; b.y += (dy / d) * step;
            b.facing = dx >= 0 ? 1 : -1;
            b.frameT += dt;
            if (b.frameT > 0.14) { b.frameT = 0; b.frame = b.frame ? 0 : 1; }
          }
        } else if (b.state === 'peck') {
          b.t += dt;
          if (b.t > 1.1) {
            b.state = 'idle';
            b.frame = 0;
            const k = b.seedKey;
            w.seeds = w.seeds.filter((s) => s.key !== k);
            w.hearts.push({ x: b.x, y: b.y - spriteOf(b.id).h - 2, t: 0 });
            props.current.onFed();
          }
        } else if (!rm) {
          // Idle life: the odd turn of the head, nothing more.
          b.turnAt -= dt;
          if (b.turnAt <= 0) { b.facing = b.facing === 1 ? -1 : 1; b.turnAt = 4 + ((b.x * 7 + clock) % 5); }
        }
      }
      for (const s of w.seeds) s.t += dt;
      for (const h of w.hearts) h.t += dt;
      w.hearts = w.hearts.filter((h) => h.t < 1.2);
    };

    // Catch up on the time spent on other screens (up to a minute).
    let away = Math.min(60, (Date.now() - w.wall) / 1000);
    while (away > 0) { update(Math.min(0.05, away)); away -= 0.05; }

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(dt);
      const clock = w.clock;
      const { reducedMotion: rm } = props.current;

      // Draw.
      g.drawImage(bg, 0, 0);
      if (!rm) { drawClouds(g, clock); drawRipples(g, clock); }
      for (const s of w.seeds) {
        const fall = Math.min(1, s.t / 0.25);
        const y = Math.round(s.y - 10 * (1 - fall));
        g.fillStyle = '#c58a2c';
        g.fillRect(Math.round(s.x) - 2, y, 1, 1);
        g.fillRect(Math.round(s.x) + 1, y - 1, 1, 1);
        g.fillRect(Math.round(s.x), y + 1, 1, 1);
        g.fillRect(Math.round(s.x) + 2, y + 1, 1, 1);
      }
      const order = [...w.birds].sort((a, b) => a.y - b.y);
      for (const b of order) {
        const sp = spriteOf(b.id);
        const flip = b.facing === -1 ? 1 : 0;
        const img = sp.frames[b.frame][flip];
        const bob = b.state === 'peck' ? (Math.floor(b.t / 0.14) % 2) : 0;
        const x = Math.round(b.x - sp.w / 2);
        const y = Math.round(b.y - sp.h) + bob;
        g.fillStyle = 'rgba(0,0,0,0.16)';
        g.fillRect(x + 2, Math.round(b.y), sp.w - 4, 1);
        g.drawImage(img, x, y);
      }
      for (const h of w.hearts) {
        if (h.t < 0) continue;
        g.globalAlpha = Math.max(0, 1 - h.t / 1.2);
        g.drawImage(heart, Math.round(h.x - 3), Math.round(h.y - 3 - h.t * 12));
        g.globalAlpha = 1;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldId]);

  function onPointer(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * H;
    // Tapped a bird?
    for (const b of [...w.birds].sort((a, c) => c.y - a.y)) {
      const sp = spriteOf(b.id);
      if (px >= b.x - sp.w / 2 - 2 && px <= b.x + sp.w / 2 + 2 && py >= b.y - sp.h - 2 && py <= b.y + 2) {
        w.hearts.push({ x: b.x, y: b.y - sp.h - 2, t: 0 });
        return;
      }
    }
    // Otherwise scatter seeds on the grass.
    let x = Math.max(8, Math.min(W - 8, px));
    const y = Math.max(GROUND_TOP + 6, Math.min(H - 3, py));
    if (((x - POND.cx) / (POND.rx + 3)) ** 2 + ((y - POND.cy) / (POND.ry + 3)) ** 2 < 1) x = POND.cx - POND.rx - 6;
    const key = ++w.seedKey;
    w.seeds.push({ key, x, y, t: 0 });
    const free = w.birds.filter((b) => b.state === 'idle');
    if (!free.length) return;
    const b = free.reduce((best, c) => (Math.hypot(c.x - x, c.y - y) < Math.hypot(best.x - x, best.y - y) ? c : best));
    const sp = spriteOf(b.id);
    const facing: 1 | -1 = x >= b.x ? 1 : -1;
    b.tx = Math.max(sp.w / 2, Math.min(W - sp.w / 2, x - facing * (sp.w / 2 - 2)));
    b.ty = y + 1;
    b.facing = facing;
    b.state = 'walk';
    b.seedKey = key;
  }

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="aviary-canvas"
      onPointerDown={onPointer}
      role="img"
      aria-label={birds.length ? `A field with ${birds.length} bird${birds.length === 1 ? '' : 's'}. Tap the grass to scatter seeds.` : 'An empty field'}
    />
  );
}

function drawBackground(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const rnd = mulberry32(7);
  // Sky in bands.
  const sky = ['#bfe4f2', '#c9e9f4', '#d4eef5', '#def2f4'];
  sky.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i * 10, W, 10); });
  // Sun.
  g.fillStyle = '#f6d36b';
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (x * x + y * y <= 26) g.fillRect(170 + x, 12 + y, 1, 1);
  // Hills.
  const hill = (cx: number, r: number, col: string, base: number) => {
    g.fillStyle = col;
    for (let x = cx - r; x <= cx + r; x++) {
      const h = Math.round(Math.sqrt(Math.max(0, r * r - (x - cx) ** 2)) * 0.45);
      g.fillRect(x, base - h, 1, h + 20);
    }
  };
  hill(30, 40, '#a7d38c', 48);
  hill(110, 55, '#99cb80', 50);
  hill(185, 38, '#a7d38c', 48);
  // Grass.
  g.fillStyle = '#86c46a';
  g.fillRect(0, GROUND_TOP - 6, W, H);
  g.fillStyle = '#7ab95f';
  for (let y = GROUND_TOP; y < H; y += 6) g.fillRect(0, y + ((y / 6) % 2), W, 1);
  // Fence.
  g.fillStyle = '#b08350';
  g.fillRect(0, 42, W, 2);
  g.fillRect(0, 47, W, 2);
  for (let x = 4; x < W; x += 14) {
    g.fillStyle = '#9a6d3e';
    g.fillRect(x, 38, 3, 14);
    g.fillStyle = '#c49864';
    g.fillRect(x, 38, 1, 14);
  }
  // Tufts and flowers.
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(rnd() * W);
    const y = GROUND_TOP + Math.floor(rnd() * (H - GROUND_TOP));
    if (((x - POND.cx) / (POND.rx + 2)) ** 2 + ((y - POND.cy) / (POND.ry + 2)) ** 2 < 1) continue;
    g.fillStyle = '#5f9e48';
    g.fillRect(x, y, 1, 2);
    g.fillRect(x + 2, y, 1, 2);
    g.fillRect(x + 1, y - 1, 1, 3);
    if (i % 9 === 0) { g.fillStyle = i % 2 ? '#f4f0e6' : '#f2c84b'; g.fillRect(x + 1, y - 2, 1, 1); }
  }
  // Pond.
  for (let y = -POND.ry; y <= POND.ry; y++) {
    for (let x = -POND.rx; x <= POND.rx; x++) {
      const d = (x / POND.rx) ** 2 + (y / POND.ry) ** 2;
      if (d > 1) continue;
      g.fillStyle = d > 0.8 ? '#5aa6c9' : '#7cc0de';
      g.fillRect(POND.cx + x, POND.cy + y, 1, 1);
    }
  }
  if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    g.fillStyle = '#d8f0f8';
    g.fillRect(POND.cx - 10, POND.cy - 3, 6, 1);
    g.fillRect(POND.cx + 4, POND.cy + 2, 4, 1);
  }
  // Feeder trough.
  g.fillStyle = '#8a5e34';
  g.fillRect(10, 68, 22, 5);
  g.fillStyle = '#a8763f';
  g.fillRect(10, 68, 22, 1);
  g.fillStyle = '#e2b155';
  g.fillRect(12, 67, 18, 1);
  g.fillStyle = '#6e4a28';
  g.fillRect(11, 73, 2, 3);
  g.fillRect(29, 73, 2, 3);
  return c;
}

function drawClouds(g: CanvasRenderingContext2D, t: number) {
  g.fillStyle = '#ffffff';
  const cloud = (x0: number, y0: number) => {
    const x = Math.round(((x0 + t * 2) % (W + 40)) - 20);
    g.fillRect(x, y0, 16, 3);
    g.fillRect(x + 3, y0 - 2, 8, 2);
    g.fillRect(x + 6, y0 - 4, 4, 2);
  };
  cloud(20, 14);
  cloud(120, 22);
}

/** Gentle movement on the pond: drifting glints and a ring that spreads and fades. */
function drawRipples(g: CanvasRenderingContext2D, t: number) {
  const { cx, cy, rx, ry } = POND;
  // Glints drift side to side.
  g.fillStyle = '#e6f6fb';
  const a = Math.round(Math.sin(t * 0.9) * 3);
  const b = Math.round(Math.sin(t * 0.7 + 2) * 3);
  g.fillRect(cx - 10 + a, cy - 3, 6, 1);
  g.fillRect(cx + 4 + b, cy + 2, 4, 1);
  g.fillRect(cx - 2 - b, cy + 5, 3, 1);
  // Two rings, out of step, each growing for 3 s.
  for (const [ox, oy, phase] of [[-6, 0, 0], [7, 1, 1.5]] as const) {
    const p = ((t + phase) % 3) / 3;
    const r = 1 + p * 9;
    g.globalAlpha = 0.75 * (1 - p);
    g.fillStyle = '#c7e8f4';
    for (let k = 0; k < 28; k++) {
      const ang = (k / 28) * Math.PI * 2;
      const x = Math.round(cx + ox + Math.cos(ang) * r);
      const y = Math.round(cy + oy + Math.sin(ang) * r * 0.4);
      if (((x - cx) / (rx - 1)) ** 2 + ((y - cy) / (ry - 1)) ** 2 < 1) g.fillRect(x, y, 1, 1);
    }
    g.globalAlpha = 1;
  }
}
