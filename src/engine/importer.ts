/**
 * Question import analysis. Nothing is written here: the UI shows the
 * report and the player confirms what to add or update.
 */
import type { Question } from './types.ts';
import { validateQuestion, type ValidationIssue } from './validate.ts';
import { normalize } from './normalize.ts';

export interface ImportReport {
  parseError?: string;
  total: number;
  toAdd: Question[];
  toUpdate: Question[];
  unchanged: string[];
  invalid: ValidationIssue[];
  invalidIds: string[];
  duplicateIdsInFile: string[];
  duplicateTextConflicts: { id: string; existingId: string }[];
  warnings: ValidationIssue[];
}

function stable(q: Question): string {
  return JSON.stringify(q, Object.keys(q).sort());
}

export function analyzeImport(text: string, existing: Question[]): ImportReport {
  const report: ImportReport = {
    total: 0, toAdd: [], toUpdate: [], unchanged: [], invalid: [], invalidIds: [], duplicateIdsInFile: [], duplicateTextConflicts: [], warnings: [],
  };
  let data: any;
  try {
    data = JSON.parse(text);
  } catch (e) {
    report.parseError = `Not valid JSON: ${(e as Error).message}`;
    return report;
  }
  const list: any[] = Array.isArray(data) ? data : Array.isArray(data?.questions) ? data.questions : data && typeof data === 'object' && data.id ? [data] : [];
  if (!list.length) {
    report.parseError = 'No questions found. Expected {"questions": [...]} or an array of questions.';
    return report;
  }
  report.total = list.length;
  const byId = new Map(existing.map((q) => [q.id, q]));
  const byText = new Map(existing.map((q) => [normalize(q.question), q.id]));
  const seenIds = new Set<string>();
  const seenTexts = new Map<string, string>();
  for (const raw of list) {
    const issues = validateQuestion(raw);
    const errors = issues.filter((i) => i.level === 'error');
    report.warnings.push(...issues.filter((i) => i.level === 'warning'));
    if (errors.length) {
      report.invalid.push(...errors);
      report.invalidIds.push(raw?.id ?? '(missing id)');
      continue;
    }
    const q = raw as Question;
    if (seenIds.has(q.id)) {
      report.duplicateIdsInFile.push(q.id);
      continue;
    }
    seenIds.add(q.id);
    const t = normalize(q.question);
    const textOwner = byText.get(t);
    if (textOwner && textOwner !== q.id) {
      report.duplicateTextConflicts.push({ id: q.id, existingId: textOwner });
      continue;
    }
    if (seenTexts.has(t)) {
      report.duplicateTextConflicts.push({ id: q.id, existingId: seenTexts.get(t)! });
      continue;
    }
    seenTexts.set(t, q.id);
    const prev = byId.get(q.id);
    if (!prev) report.toAdd.push(q);
    else if (stable(prev) === stable(q)) report.unchanged.push(q.id);
    else report.toUpdate.push(q);
  }
  return report;
}
