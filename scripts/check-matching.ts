/**
 * Check that every canonical answer and alias in the given file(s) is accepted as
 * itself, and no listed incorrect answer is accepted, using the whole-bank lexicon.
 * Usage: node scripts/check-matching.ts src/data/questions/<file>.json
 */
import { readFileSync, readdirSync } from 'node:fs';
import { matchAnswer, buildLexicon } from '../src/engine/match.ts';
import type { Question } from '../src/engine/types.ts';

const dir = new URL('../src/data/questions/', import.meta.url).pathname;
const all: Question[] = readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => {
  try { return JSON.parse(readFileSync(dir + f, 'utf8')).questions; } catch { return []; }
});
const lex = buildLexicon(all);
const targets: Question[] = process.argv.slice(2).length
  ? process.argv.slice(2).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')).questions)
  : all;
let problems = 0;
for (const q of targets) {
  q.answers.forEach((a, i) => {
    for (const t of [a.canonicalAnswer, ...a.aliases]) {
      const r = matchAnswer(t, q, lex);
      if (r.kind !== 'accepted' || r.answerIndex !== i) {
        problems++;
        console.log(`${q.id}: "${t}" -> ${r.kind}${r.kind === 'accepted' ? ` (matched "${q.answers[r.answerIndex].canonicalAnswer}" instead)` : ''}`);
      }
    }
  });
  for (const w of q.incorrectAnswers) {
    const r = matchAnswer(w.answer, q, lex);
    if (r.kind === 'accepted') { problems++; console.log(`${q.id}: incorrect "${w.answer}" is accepted as ${q.answers[r.answerIndex].canonicalAnswer}`); }
  }
}
console.log(problems ? `\n${problems} matching problem(s)` : `Matching OK (${targets.length} questions)`);
if (problems) process.exit(1);
