/** Scoring and bird rewards. */
import { TIER_POINTS, type Tier } from './types.ts';

export const STANDARD_QUESTIONS = 7;
export const MAX_POINTS_PER_QUESTION = 100;
export const STANDARD_MAX = STANDARD_QUESTIONS * MAX_POINTS_PER_QUESTION; // 700

/** Score birds, chicken to cassowary. */
export type AnimalId = 'chicken' | 'kiwi' | 'ostrich' | 'peacock' | 'dodo' | 'cassowary';
/** 'rarebird' only names the rare-answer info record; it is not a collectible. */
export type RewardId = AnimalId | 'rarebird';

export interface AnimalInfo {
  id: RewardId;
  name: string;
  min: number;
  max: number;
  message: string;
}

/** Thresholds on the 700-point scale, from lowest. Below 30 seeds there is no bird. */
export const ANIMALS: AnimalInfo[] = [
  { id: 'chicken', name: 'Chicken', min: 30, max: 79, message: 'Everyone starts in the coop. Good honest scratching around.' },
  { id: 'kiwi', name: 'Kiwi', min: 80, max: 159, message: 'Small, shy and sharper than it looks.' },
  { id: 'ostrich', name: 'Ostrich', min: 160, max: 249, message: 'Big strides. Your knowledge covers serious ground.' },
  { id: 'peacock', name: 'Peacock', min: 250, max: 339, message: 'The showiest bird in the aviary. Go on, flaunt it.' },
  // The owl keeps the id 'dodo' so birds earned before the rename still count.
  { id: 'dodo', name: 'Owl', min: 340, max: 499, message: 'Wise, sharp-eyed and calm under pressure. A seriously strong day.' },
  { id: 'cassowary', name: 'Cassowary', min: 500, max: 700, message: 'The rarest score bird of all: bold, brilliant and slightly terrifying. An exceptional day.' },
];

/** Legacy info record for answers marked darkHorse in the data (no longer shown to players). */
export const DARK_HORSE: AnimalInfo = {
  id: 'rarebird',
  name: 'Rare answer',
  min: 0,
  max: 0,
  message: 'You found an answer almost nobody thinks of.',
};

/** Shown when the score stays under the first bird (30 seeds). */
export const EGG = { name: 'No bird', message: 'No bird this time. Reach 30 seeds for a chicken.' };

export function pointsForTier(tier: Tier): number {
  return TIER_POINTS[tier];
}

/** Scale a score from an n-question game to the 700-point standard. */
export function normalizeScore(total: number, questionCount: number): number {
  if (questionCount <= 0) return 0;
  if (questionCount === STANDARD_QUESTIONS) return total;
  return Math.round((total / (questionCount * MAX_POINTS_PER_QUESTION)) * STANDARD_MAX);
}

/** Bird earned for a 700-scale score, or null below 30. */
export function animalForScore(normalized: number): AnimalInfo | null {
  let found: AnimalInfo | null = null;
  for (const a of ANIMALS) if (normalized >= a.min) found = a;
  return found;
}

/** The next bird up from a 700-scale score, or null at the top. */
export function nextAnimal(normalized: number): AnimalInfo | null {
  return ANIMALS.find((a) => normalized < a.min) ?? null;
}

export function animalInfo(id: RewardId | string): AnimalInfo {
  if (id === 'rarebird' || id === 'darkhorse') return DARK_HORSE;
  return ANIMALS.find((a) => a.id === id) ?? ANIMALS[0];
}
