/**
 * Question bank loader. Every JSON file in ./questions is bundled
 * automatically: to add a batch, drop a new file there and rebuild.
 * Questions imported or edited in the app (customQuestions) override
 * built-in ones with the same id.
 */
import type { Question, QuestionBankFile } from '../engine/types.ts';
import { validateBank } from '../engine/validate.ts';

const modules = import.meta.glob('./questions/*.json', { eager: true, import: 'default' }) as Record<string, QuestionBankFile | Question[]>;

function loadBuiltIn(): { questions: Question[]; files: { file: string; count: number }[]; problems: string[] } {
  const raw: unknown[] = [];
  const files: { file: string; count: number }[] = [];
  for (const [path, mod] of Object.entries(modules).sort()) {
    const qs = Array.isArray(mod) ? mod : mod?.questions ?? [];
    files.push({ file: path.split('/').pop()!, count: qs.length });
    raw.push(...qs);
  }
  const res = validateBank(raw);
  const problems = res.issues.filter((i) => i.level === 'error').map((i) => `${i.id}: ${i.message}`);
  return { questions: res.valid, files, problems };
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
