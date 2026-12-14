/**
 * Question bank validation. Pure functions, used by the in-app importer
 * and by `npm run validate` (scripts/validate-questions.ts).
 */
import {
  CATEGORIES,
  DIFFICULTIES,
  QUESTION_TYPES,
  REVIEW_STATUSES,
  SPECIALTIES,
  TIERS,
  TIER_POINTS,
  type Question,
} from './types.ts';
import { normalize } from './normalize.ts';

export interface ValidationIssue {
  id: string;
  level: 'error' | 'warning';
  message: string;
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Validate one question object. Returns issues (empty = valid). */
export function validateQuestion(q: any): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const id = q && typeof q.id === 'string' ? q.id : '(missing id)';
  const err = (message: string) => issues.push({ id, level: 'error', message });
  const warn = (message: string) => issues.push({ id, level: 'warning', message });

  if (!q || typeof q !== 'object') {
    err('Question is not an object');
    return issues;
  }
  if (!isStr(q.id) || !/^[A-Z0-9]{2,8}-[0-9A-Za-z_-]{1,12}$/.test(q.id)) err('id must look like ABCD-0001');
  if (!isStr(q.question)) err('question text missing');
  if (!SPECIALTIES.includes(q.specialty)) err(`specialty "${q.specialty}" is not one of the allowed specialties`);
  if (!isStr(q.subspecialty)) err('subspecialty missing');
  if (q.category !== undefined && !CATEGORIES.includes(q.category)) err(`category "${q.category}" is not one of the allowed categories`);
  if (!isStrArr(q.tags)) err('tags must be a string array');
  if (!QUESTION_TYPES.includes(q.questionType)) err(`questionType "${q.questionType}" invalid`);
  if (!DIFFICULTIES.includes(q.difficulty)) err(`difficulty "${q.difficulty}" invalid`);
  if (!REVIEW_STATUSES.includes(q.reviewStatus)) err(`reviewStatus "${q.reviewStatus}" invalid`);
  if (!isStr(q.explanation)) err('general explanation missing');
  if (!Array.isArray(q.references)) err('references must be an array');
  else
    q.references.forEach((r: any, i: number) => {
      if (!r || !isStr(r.title)) err(`reference ${i} needs a title`);
    });
  if (!Array.isArray(q.incorrectAnswers)) err('incorrectAnswers must be an array');
  else
    q.incorrectAnswers.forEach((w: any, i: number) => {
      if (!w || !isStr(w.answer) || !isStr(w.explanation)) err(`incorrectAnswers[${i}] needs answer and explanation`);
      if (w && w.aliases !== undefined && !isStrArr(w.aliases)) err(`incorrectAnswers[${i}].aliases must be strings`);
    });
  if (q.vagueAnswers !== undefined) {
    if (!Array.isArray(q.vagueAnswers)) err('vagueAnswers must be an array');
    else
      q.vagueAnswers.forEach((v: any, i: number) => {
        if (!v || !isStr(v.term) || !isStr(v.prompt)) err(`vagueAnswers[${i}] needs term and prompt`);
      });
  }

  if (!Array.isArray(q.answers) || q.answers.length === 0) {
    err('answers must be a non-empty array');
    return issues;
  }
  if (q.answers.length < 3) warn(`only ${q.answers.length} accepted answers`);
  if (q.category !== undefined && q.answers.length < 20) warn(`category prompt has only ${q.answers.length} answers (aim for 40+)`);

  const seen = new Map<string, string>();
  const tiersUsed = new Set<string>();
  q.answers.forEach((a: any, i: number) => {
    const label = a && isStr(a.canonicalAnswer) ? a.canonicalAnswer : `answers[${i}]`;
    if (!a || !isStr(a.canonicalAnswer)) err(`answers[${i}].canonicalAnswer missing`);
    if (!a || !isStrArr(a.aliases)) err(`${label}: aliases must be a string array`);
    if (!TIERS.includes(a?.tier)) err(`${label}: tier "${a?.tier}" invalid`);
    else {
      tiersUsed.add(a.tier);
      if (a.points !== TIER_POINTS[a.tier as keyof typeof TIER_POINTS])
        err(`${label}: points ${a.points} do not match tier ${a.tier} (${TIER_POINTS[a.tier as keyof typeof TIER_POINTS]})`);
    }
    if (typeof a?.darkHorse !== 'boolean') err(`${label}: darkHorse must be boolean`);
    if (a?.darkHorse && a.tier !== 'Professor') err(`${label}: Dark Horse answers must be Professor tier`);
    if (q.category === undefined && !isStr(a?.explanation)) err(`${label}: explanation missing`);
    if (a?.explanation !== undefined && typeof a.explanation !== 'string') err(`${label}: explanation must be text`);
    if (a?.darkHorse && !isStr(a?.darkHorseNote) && !isStr(a?.explanation)) err(`${label}: Rare answer answers need a darkHorseNote`);
    const terms = [a?.canonicalAnswer, ...(isStrArr(a?.aliases) ? a.aliases : [])].filter(isStr);
    for (const t of terms) {
      const n = normalize(t);
      if (!n) continue;
      const prev = seen.get(n);
      if (prev && prev !== label) err(`alias conflict: "${t}" is used by both "${prev}" and "${label}"`);
      seen.set(n, label);
    }
  });
  if (Array.isArray(q.incorrectAnswers)) {
    for (const w of q.incorrectAnswers) {
      for (const t of [w?.answer, ...(isStrArr(w?.aliases) ? w.aliases : [])].filter(isStr)) {
        const owner = seen.get(normalize(t));
        if (owner) err(`incorrect answer "${t}" collides with accepted answer "${owner}"`);
      }
    }
  }
  if (tiersUsed.size < 2) warn('answers span fewer than two tiers');
  return issues;
}

export interface BankValidation {
  valid: Question[];
  issues: ValidationIssue[];
  duplicateIds: string[];
  duplicateTexts: string[];
}

/** Validate a list of questions, detecting duplicate ids / question text. */
export function validateBank(questions: unknown[]): BankValidation {
  const issues: ValidationIssue[] = [];
  const valid: Question[] = [];
  const ids = new Set<string>();
  const texts = new Set<string>();
  const duplicateIds: string[] = [];
  const duplicateTexts: string[] = [];
  for (const raw of questions) {
    const qi = validateQuestion(raw);
    issues.push(...qi);
    const q = raw as Question;
    if (qi.some((i) => i.level === 'error')) continue;
    if (ids.has(q.id)) {
      duplicateIds.push(q.id);
      issues.push({ id: q.id, level: 'error', message: 'duplicate id' });
      continue;
    }
    // A retired question may share its text with the question that replaced it.
    const t = q.reviewStatus === 'Disabled' ? '' : normalize(q.question);
    if (t && texts.has(t)) {
      duplicateTexts.push(q.id);
      issues.push({ id: q.id, level: 'error', message: 'duplicate question text' });
      continue;
    }
    ids.add(q.id);
    if (t) texts.add(t);
    valid.push(q);
  }
  return { valid, issues, duplicateIds, duplicateTexts };
}
