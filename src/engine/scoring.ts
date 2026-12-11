/** Scoring and animal rewards. */
import { TIER_POINTS, type Tier } from './types.ts';

export const STANDARD_QUESTIONS = 7;
export const MAX_POINTS_PER_QUESTION = 100;
export const STANDARD_MAX = STANDARD_QUESTIONS * MAX_POINTS_PER_QUESTION; // 700

export type AnimalId = 'mule' | 'donkey' | 'horse' | 'okapi' | 'zebra';
export type RewardId = AnimalId | 'darkhorse';

export interface AnimalInfo {
  id: RewardId;
  name: string;
  min: number;
  max: number;
  message: string;
}

/** Thresholds on the 700-point scale. Ordered from lowest. */
export const ANIMALS: AnimalInfo[] = [
  { id: 'mule', name: 'Mule', min: 30, max: 79, message: 'Steady and stubborn. A respectable start.' },
  { id: 'donkey', name: 'Donkey', min: 80, max: 159, message: 'Reliable recall. The ward round can count on you.' },
  { id: 'horse', name: 'Horse', min: 160, max: 249, message: 'Solid, broad knowledge. Galloping along nicely.' },
  { id: 'okapi', name: 'Okapi', min: 250, max: 339, message: 'Rare and quietly impressive. Few spot an okapi.' },
  { id: 'zebra', name: 'Zebra', min: 340, max: 700, message: 'When you hear hoofbeats, you thought of zebras. Outstanding.' },
];

export const DARK_HORSE: AnimalInfo = {
  id: 'darkhorse',
  name: 'Dark Horse',
  min: 0,
  max: 0,
  message: 'You found an answer almost nobody thinks of. A true dark horse.',
};

export function pointsForTier(tier: Tier): number {
  return TIER_POINTS[tier];
}

/** Scale a score from an n-question game to the 700-point standard. */
export function normalizeScore(total: number, questionCount: number): number {
  if (questionCount <= 0) return 0;
  if (questionCount === STANDARD_QUESTIONS) return total;
  return Math.round((total / (questionCount * MAX_POINTS_PER_QUESTION)) * STANDARD_MAX);
}

/** Animal earned for a 700-scale score, or null below 30. */
export function animalForScore(normalized: number): AnimalInfo | null {
  let found: AnimalInfo | null = null;
  for (const a of ANIMALS) if (normalized >= a.min) found = a;
  return found;
}

export function animalInfo(id: RewardId): AnimalInfo {
  return id === 'darkhorse' ? DARK_HORSE : ANIMALS.find((a) => a.id === id)!;
}
