/**
 * Core data types for Fledged.
 * The question bank schema here is the single source of truth: the
 * build-time validator (scripts/validate-questions.ts), the in-app importer
 * and the game engine all use these types.
 */

export const TIERS = ['Student', 'Foundation', 'Registrar', 'Consultant', 'Professor'] as const;
export type Tier = (typeof TIERS)[number];
/** What players see for each tier. The ids above stay as they are in the question data. */
export const TIER_LABELS: Record<Tier, string> = {
  Student: 'Medical Student',
  Foundation: 'Junior Registrar',
  Registrar: 'Senior Registrar',
  Consultant: 'Consultant',
  Professor: 'Professor',
};

export const TIER_POINTS: Record<Tier, number> = {
  Student: 30,
  Foundation: 45,
  Registrar: 60,
  Consultant: 80,
  Professor: 100,
};

export const DIFFICULTIES = ['Basic', 'Intermediate', 'Advanced'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const REVIEW_STATUSES = ['Unreviewed', 'Needs correction', 'Reviewed', 'Disabled'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const QUESTION_TYPES = [
  'Aetiology',
  'Clinical features',
  'Complications',
  'Associations',
  'Pharmacology',
  'Anatomy',
  'Investigations',
  'Clinical scenario',
  'Management',
  'Classification',
  'Mechanism',
  'Other',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** Broad specialties used for filtering and statistics. */
export const SPECIALTIES = [
  'Anatomy',
  'Physiology',
  'Biochemistry & Genetics',
  'Pathology',
  'Microbiology',
  'Pharmacology',
  'Internal Medicine',
  'Surgery',
  'Paediatrics',
  'Obstetrics & Gynaecology',
  'Psychiatry',
  'Ophthalmology',
  'Otorhinolaryngology',
  'Anaesthesia & Critical Care',
  'Emergency Medicine',
  'Community Medicine',
  'Forensic Medicine & Ethics',
  'Radiology',
] as const;
export type Specialty = (typeof SPECIALTIES)[number];

/**
 * Daily themes. Questions with a category are broad "name a ..." prompts with long
 * answer lists; each Daily Challenge announces the categories it draws from.
 */
export const CATEGORIES = [
  'Neurology',
  'Psychiatry',
  'Paediatrics',
  'ObGyn',
  'Cardiology',
  'Respiratory',
  'Gastroenterology',
  'Nephrology',
  'Endocrinology',
  'HaemOnc',
  'Dermatology',
  'Ophthalmology',
  'ENT',
  'Infectious Disease',
  'Pharmacology',
  'Emergency Medicine',
  'Surgery',
  'Anatomy',
  'Public Health',
  'Terminology',
  'Eponyms',
  'Hospital Life',
  'Mixed Bag',
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Answer {
  canonicalAnswer: string;
  aliases: string[];
  tier: Tier;
  points: number;
  darkHorse: boolean;
  /** Required for classic questions; optional for category prompts. */
  explanation?: string;
  /** Why this Dark Horse answer is interesting (only when darkHorse is true). */
  darkHorseNote?: string;
}

export interface IncorrectAnswer {
  answer: string;
  aliases?: string[];
  explanation: string;
}

/** An answer that is too vague: the player is asked to be more specific. */
export interface VagueAnswer {
  term: string;
  aliases?: string[];
  prompt: string;
}

export interface Reference {
  title: string;
  url?: string;
  note?: string;
}

export interface Question {
  id: string;
  question: string;
  specialty: Specialty;
  subspecialty: string;
  /** Daily theme (broad prompt). Absent for classic, narrower questions. */
  category?: Category;
  tags: string[];
  questionType: QuestionType;
  difficulty: Difficulty;
  answers: Answer[];
  incorrectAnswers: IncorrectAnswer[];
  vagueAnswers?: VagueAnswer[];
  hint?: string;
  explanation: string;
  references: Reference[];
  reviewStatus: ReviewStatus;
  /** For a retired question: the question that took its place in past days' sets. */
  replacedBy?: string;
  lastReviewed?: string | null;
  /** Jurisdiction note where guidance differs by country. */
  jurisdiction?: string;
}

export interface QuestionBankFile {
  bank: string;
  version: number;
  questions: Question[];
}
