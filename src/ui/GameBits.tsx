/**
 * Shared game-screen pieces: the seed track with bird milestones, the row of
 * tier-coloured question squares, and the "bird hatched" card.
 */
import React from 'react';
import { ANIMALS, animalForScore, nextAnimal, normalizeScore, type AnimalInfo } from '../engine/scoring.ts';
import type { GameState, QuestionRun } from '../engine/game.ts';
import type { Question, Tier } from '../engine/types.ts';
import { AnimalArt, Seed } from './Animals.tsx';

/** Piecewise scale: birds evenly spaced, the Black Swan (480+) at the far right end. */
const STOPS: [number, number][] = [[0, 0], [30, 8], [110, 31], [220, 54], [340, 77], [480, 100], [700, 100]];
export function trackPos(score: number): number {
  const s = Math.max(0, Math.min(700, score));
  for (let i = 1; i < STOPS.length; i++) {
    const [a, pa] = STOPS[i - 1];
    const [b, pb] = STOPS[i];
    if (s <= b) return pa + ((s - a) / (b - a)) * (pb - pa);
  }
  return 100;
}

export function article(name: string): string {
  return /^[aeiou]/i.test(name) ? `an ${name.toLowerCase()}` : `a ${name.toLowerCase()}`;
}

/** Points that count towards the bird (hints and reveals don't). */
export function countedPoints(r: QuestionRun): number {
  return r.hintUsed || r.revealed ? 0 : r.points;
}

export function tierOfRun(r: QuestionRun, q: Question | undefined): Tier | null {
  if (r.status !== 'correct' || r.answerIndex == null || !q) return null;
  return q.answers[r.answerIndex]?.tier ?? null;
}

/** Seed track: progress towards each bird on the 700-seed scale. */
export function ScoreTrack({ game, qmap, upTo }: { game: GameState; qmap: Map<string, Question>; upTo?: number }) {
  const n = game.runs.length;
  const runs = game.runs.slice(0, upTo ?? n);
  const raw = runs.reduce((s, r) => s + countedPoints(r), 0);
  const score = normalizeScore(raw, n);
  const next = nextAnimal(score);
  const have = animalForScore(score);
  // Coloured segments, one per scoring question.
  let cum = 0;
  const segs = runs.map((r, i) => {
    const pts = countedPoints(r);
    if (!pts) return null;
    const from = trackPos(normalizeScore(cum, n));
    cum += pts;
    const to = trackPos(normalizeScore(cum, n));
    const tier = tierOfRun(r, qmap.get(r.qid));
    return <span key={i} className={`seg tf-${tier ?? 'Student'}`} style={{ left: `${from}%`, width: `${Math.max(0.6, to - from)}%` }} />;
  });
  return (
    <div className="track" aria-label={`${score} seeds${next ? `, ${next.min - score} to ${article(next.name)}` : ''}`}>
      <div className="track-birds" aria-hidden="true">
        {ANIMALS.map((a) => (
          <span key={a.id} className={`track-bird ${score >= a.min ? 'got' : ''} ${have?.id === a.id ? 'current' : ''} ${trackPos(a.min) >= 100 ? 'end' : ''}`} style={{ left: `${trackPos(a.min)}%` }}>
            <AnimalArt id={a.id} size={34} title="" />
          </span>
        ))}
      </div>
      <div className="track-bar" aria-hidden="true">
        {segs}
        {ANIMALS.filter((a) => trackPos(a.min) < 100).map((a) => <i key={a.id} className="tick" style={{ left: `${trackPos(a.min)}%` }} />)}
      </div>
      <div className="track-foot">
        <span className="seeds"><Seed size={16} /> {score}</span>
        <span className="muted">{next ? `${next.min - score} to ${article(next.name)}` : 'Top of the sky'}</span>
      </div>
    </div>
  );
}

/** One square per question, coloured by the tier earned. */
export function TierSquares({ game, qmap, current, onPick, big = false }: { game: GameState | { runs: QuestionRun[] }; qmap: Map<string, Question>; current?: number; onPick?: (i: number) => void; big?: boolean }) {
  return (
    <div className={`squares ${big ? 'big' : ''}`} role="list">
      {game.runs.map((r, i) => {
        const tier = tierOfRun(r, qmap.get(r.qid));
        const open = r.status === 'pending' || r.status === 'active' || r.status === 'paused';
        const cls = tier ? `tf-${tier}` : open ? 'open' : 'miss';
        const label = `Question ${i + 1}: ${tier ?? (open ? 'not answered yet' : 'no seeds')}`;
        const inner = <>{big ? null : i + 1}</>;
        return onPick ? (
          <button key={i} role="listitem" className={`sq ${cls} ${current === i ? 'cur' : ''}`} aria-label={label} onClick={() => onPick(i)}>{inner}</button>
        ) : (
          <span key={i} role="listitem" className={`sq ${cls} ${current === i ? 'cur' : ''}`} aria-label={label}>{inner}</span>
        );
      })}
    </div>
  );
}

/** The bird earned by crossing a threshold on this question, if any. */
export function hatchedOn(game: GameState, index: number): AnimalInfo | null {
  if (game.config.mode === 'zen' || game.config.mode === 'survival') return null;
  const n = game.runs.length;
  const before = normalizeScore(game.runs.slice(0, index).reduce((s, r) => s + countedPoints(r), 0), n);
  const after = normalizeScore(game.runs.slice(0, index + 1).reduce((s, r) => s + countedPoints(r), 0), n);
  const a = animalForScore(after);
  return a && a.id !== animalForScore(before)?.id ? a : null;
}

export function HatchedCard({ bird }: { bird: AnimalInfo }) {
  const next = nextAnimal(bird.min);
  return (
    <div className="hatch anim-pop" role="status">
      <AnimalArt id={bird.id} size={84} title={bird.name} />
      <div>
        <div className="hatch-kicker">{bird.min}+ seeds</div>
        <div className="hatch-title">{bird.name} unlocked!</div>
        <div className="small muted">{next ? `Bank it, or keep going for ${article(next.name)}.` : 'The highest bird in the sky.'}</div>
      </div>
    </div>
  );
}

const TIER_LINE: Record<Tier, string> = {
  Student: 'A medical student answer',
  Foundation: 'A junior registrar answer',
  Registrar: 'A senior registrar answer',
  Consultant: 'A consultant answer',
  Professor: 'A professor answer',
};
export function tierLine(t: Tier): string {
  return TIER_LINE[t];
}
