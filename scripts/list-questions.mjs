// Print existing question texts (optionally filtered by specialty substring), to avoid duplicates.
// Usage: node scripts/list-questions.mjs [specialty-substring]
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../src/data/questions/', import.meta.url).pathname;
const f = (process.argv[2] ?? '').toLowerCase();
for (const file of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(dir + file, 'utf8'));
  for (const q of d.questions ?? d) if (!f || `${q.specialty} ${q.subspecialty}`.toLowerCase().includes(f)) console.log(`${q.id}\t${q.category ?? q.specialty} / ${q.subspecialty}\t${q.question}`);
}
