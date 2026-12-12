/**
 * Whole-bank integrity: every question validates, ids/text are unique, and
 * every canonical answer and alias is recognised as itself by the matcher.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { validateBank } from '../src/engine/validate.ts';
import { matchAnswer, buildLexicon } from '../src/engine/match.ts';
import type { Question } from '../src/engine/types.ts';

const dir = new URL('../src/data/questions/', import.meta.url).pathname;
const all: Question[] = readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(readFileSync(dir + f, 'utf8')).questions);
const lex = buildLexicon(all);

describe('question bank', () => {
  it('has a substantial, valid bank', () => {
    const r = validateBank(all);
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(r.valid.length).toBeGreaterThanOrEqual(300);
  });
  it('recognises every canonical answer and alias as the right answer', () => {
    const problems: string[] = [];
    for (const q of all) {
      q.answers.forEach((a, i) => {
        for (const t of [a.canonicalAnswer, ...a.aliases]) {
          const r = matchAnswer(t, q, lex);
          if (r.kind !== 'accepted' || r.answerIndex !== i) problems.push(`${q.id}: "${t}" -> ${r.kind}${r.kind === 'accepted' ? ` (${q.answers[r.answerIndex].canonicalAnswer})` : ''}`);
        }
      });
    }
    expect(problems).toEqual([]);
  });
  it('never accepts a listed incorrect answer', () => {
    const problems: string[] = [];
    for (const q of all) for (const w of q.incorrectAnswers) {
      const r = matchAnswer(w.answer, q, lex);
      if (r.kind === 'accepted') problems.push(`${q.id}: incorrect "${w.answer}" accepted as ${q.answers[r.answerIndex].canonicalAnswer}`);
    }
    expect(problems).toEqual([]);
  });
  it('recognises misspelt known-incorrect answers', () => {
    const q = all.find((x) => x.id === 'NERV-0010')!;
    for (const t of ['gillian barre', 'guillan barre', 'gulian bare']) expect(matchAnswer(t, q, lex).kind).toBe('incorrect');
  });
});
