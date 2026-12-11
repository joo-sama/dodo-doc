// Usage: node scripts/validate-vet.ts [file ...]  (defaults to every file in src/data/vet)
import { readFileSync, readdirSync } from 'node:fs';
import { validateVetCases } from '../src/engine/vet.ts';
const dir = new URL('../src/data/vet/', import.meta.url);
const files = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => new URL(f, dir).pathname);
const all: unknown[] = [];
for (const f of files) all.push(...JSON.parse(readFileSync(f, 'utf8')));
const { valid, errors } = validateVetCases(all);
const pos = [0, 0, 0, 0];
for (const c of valid) pos[c.answer]++;
console.log(`Valid vet cases: ${valid.length}/${all.length}; answer positions A-D: ${pos.join('/')}`);
for (const e of errors) console.log('ERROR', e);
process.exit(errors.length ? 1 : 0);
