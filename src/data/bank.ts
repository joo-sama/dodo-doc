/**
 * Question bank loader. Every JSON file in ./questions is bundled
 * automatically: to add a batch, drop a new file there and rebuild.
 * Questions imported or edited in the app (customQuestions) override
 * built-in ones with the same id.
 */
import type { Question, QuestionBankFile } from '../engine/types.ts';

const modules = import.meta.glob('./questions/*.json', { eager: true, import: 'default' }) as Record<string, QuestionBankFile | Question[]>;

function loadBuiltIn(): { questions: Question[]; files: { file: string; count: number }[]; problems: string[] } {
  const raw: unknown[] = [];
  const files: { file: string; count: number }[] = [];
  for (const [path, mod] of Object.entries(modules).sort()) {
    const qs = Array.isArray(mod) ? mod : mod?.questions ?? [];
    files.push({ file: path.split('/').pop()!, count: qs.length });
    raw.push(...qs);
  }
  // Built-in files are fully validated by the test suite and scripts/validate-questions.ts,
  // so at start-up only a cheap structural check runs (full validation of ~1,000 large
  // questions costs seconds on a phone). Imported questions still get full validation.
  const problems: string[] = [];
  const seen = new Set<string>();
  const questions: Question[] = [];
  for (const q of raw as Question[]) {
    if (!q || typeof q.id !== 'string' || typeof q.question !== 'string' || !Array.isArray(q.answers) || !q.answers.length || !Array.isArray(q.incorrectAnswers)) {
      problems.push(`${(q as any)?.id ?? '?'}: malformed question`);
      continue;
    }
    if (seen.has(q.id)) { problems.push(`${q.id}: duplicate id`); continue; }
    seen.add(q.id);
    questions.push(q);
  }
  return { questions, files, problems };
}

export const BUILT_IN = loadBuiltIn();
export const BUILT_IN_IDS = new Set(BUILT_IN.questions.map((q) => q.id));

/** Merge built-in and custom questions (custom wins on id). */
export function mergeBank(custom: Question[]): Question[] {
  const byId = new Map<string, Question>();
  for (const q of BUILT_IN.questions) byId.set(q.id, q);
  for (const q of custom) byId.set(q.id, q);
  return [...byId.values()];
}
