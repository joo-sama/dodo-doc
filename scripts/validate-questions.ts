/**
 * Validate every question bank file in src/data/questions.
 * Usage: npm run validate   (or: node scripts/validate-questions.ts [file...])
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { validateBank } from '../src/engine/validate.ts';
import { TIERS } from '../src/engine/types.ts';

const dir = new URL('../src/data/questions/', import.meta.url).pathname;
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => join(dir, f));

let all: any[] = [];
let failed = false;
for (const f of files) {
  try {
    const data = JSON.parse(readFileSync(f, 'utf8'));
    const qs = Array.isArray(data) ? data : data.questions;
    if (!Array.isArray(qs)) throw new Error('no questions array');
    all = all.concat(qs);
    console.log(`${f.split('/').pop()}: ${qs.length} questions`);
  } catch (e) {
    failed = true;
    console.error(`${f}: cannot parse - ${(e as Error).message}`);
  }
}
const res = validateBank(all);
const errors = res.issues.filter((i) => i.level === 'error');
const warnings = res.issues.filter((i) => i.level === 'warning');
for (const i of errors) console.error(`ERROR   ${i.id}: ${i.message}`);
for (const i of warnings) console.warn(`warning ${i.id}: ${i.message}`);
const answers = res.valid.reduce((n, q) => n + q.answers.length, 0);
const tierCounts = Object.fromEntries(TIERS.map((t) => [t, 0]));
let dh = 0;
for (const q of res.valid) for (const a of q.answers) { tierCounts[a.tier]++; if (a.darkHorse) dh++; }
const bySpec: Record<string, number> = {};
for (const q of res.valid) bySpec[q.specialty] = (bySpec[q.specialty] ?? 0) + 1;
console.log(`\nValid questions: ${res.valid.length}/${all.length}; accepted answers: ${answers}; dark horses: ${dh}`);
console.log('Tiers:', tierCounts);
console.log('By specialty:', bySpec);
if (errors.length || failed) process.exit(1);
