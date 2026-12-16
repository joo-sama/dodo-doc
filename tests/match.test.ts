import { describe, expect, it } from 'vitest';
import { matchAnswer, buildLexicon } from '../src/engine/match.ts';
import { HTN, OTHER } from './fixtures.ts';

const lex = buildLexicon([HTN, OTHER]);
const m = (s: string) => matchAnswer(s, HTN, lex);
const accepted = (s: string) => {
  const r = m(s);
  return r.kind === 'accepted' ? HTN.answers[r.answerIndex].canonicalAnswer : `(${r.kind})`;
};

describe('answer matching', () => {
  it('matches exact terms and case/whitespace', () => {
    expect(accepted('Chronic kidney disease')).toBe('Chronic kidney disease');
    expect(accepted('  chronic   KIDNEY disease ')).toBe('Chronic kidney disease');
  });
  it('matches abbreviations and synonyms', () => {
    expect(accepted('ckd')).toBe('Chronic kidney disease');
    expect(accepted('SLE')).toBe('Systemic lupus erythematosus');
    expect(accepted("Conn's syndrome")).toBe('Primary aldosteronism');
    expect(accepted('conns syndrome')).toBe('Primary aldosteronism');
    expect(accepted('T1DM')).toBe('Type 1 diabetes mellitus');
  });
  it('handles British/American spelling', () => {
    expect(accepted('Pheochromocytoma')).toBe('Phaeochromocytoma');
    expect(accepted('iron deficiency anemia')).toBe('Iron deficiency anaemia');
    expect(accepted('iron-deficiency anaemia')).toBe('Iron deficiency anaemia');
  });
  it('handles possessives, plurals and word order', () => {
    expect(accepted('Graves disease')).toBe("Graves' disease");
    expect(accepted('graves')).toBe("Graves' disease");
    expect(accepted('Cushing syndrome')).toBe("Cushing's syndrome");
    expect(accepted('Diabetes mellitus type 1')).toBe('Type 1 diabetes mellitus');
    expect(accepted('type I diabetes mellitus')).toBe('Type 1 diabetes mellitus');
    expect(accepted('aortic coarctation')).toBe('(unrecognized)');
    expect(accepted('coarctation of aorta')).toBe('Coarctation of the aorta');
    expect(accepted('Liddles syndrome')).toBe('Liddle syndrome');
  });
  it('tolerates minor typos', () => {
    expect(accepted('phaeochromocytma')).toBe('Phaeochromocytoma');
    expect(accepted('renal artery stenossi')).toBe('Renal artery stenosis');
    expect(accepted('primary aldosteronsim')).toBe('Primary aldosteronism');
  });
  it('does not equate medically distinct look-alikes', () => {
    expect(accepted('hypothyroidism')).toBe('(unrecognized)');
    expect(accepted('Type 2 diabetes mellitus')).not.toBe('Type 1 diabetes mellitus');
    expect(accepted('diabetes insipidus')).toBe('(unrecognized)');
    expect(accepted('CKS')).toBe('(unrecognized)');
  });
  it('asks for clarification when ambiguous', () => {
    const r = m('hyperparathyroidism');
    expect(r.kind).toBe('ambiguous');
    if (r.kind === 'ambiguous') expect(r.options.length).toBe(2);
  });
  it('asks for specificity when vague', () => {
    expect(m('kidney disease').kind).toBe('vague');
    expect(m('anaemia').kind).toBe('vague');
  });
  it('reports known incorrect answers', () => {
    expect(m('essential hypertension').kind).toBe('incorrect');
  });
  it('detects multiple answers', () => {
    expect(m('CKD, SLE').kind).toBe('multiple');
    expect(m('phaeochromocytoma or liddle syndrome').kind).toBe('multiple');
  });
  it('handles empty and very long input', () => {
    expect(m('   ').kind).toBe('empty');
    expect(m('?!').kind).toBe('empty');
    expect(m('x'.repeat(500)).kind).toBe('tooLong');
  });
  it('marks unknown answers unrecognised, not wrong', () => {
    expect(m('banana').kind).toBe('unrecognized');
  });
});

describe('single-letter distinctions', () => {
  const Q = { ...HTN, id: 'TEST-0009', answers: [
    { ...HTN.answers[0], canonicalAnswer: 'Kerley A lines', aliases: [] },
    { ...HTN.answers[1], canonicalAnswer: 'Kerley B lines', aliases: [] },
    { ...HTN.answers[2], canonicalAnswer: 'Hepatitis A', aliases: ['HAV'] },
  ], incorrectAnswers: [], vagueAnswers: [] };
  it('keeps A/B distinct and ignores a leading article', () => {
    const r = matchAnswer('Kerley lines', Q);
    expect(r.kind).toBe('ambiguous');
    const b = matchAnswer('kerly b lines', Q);
    expect(b.kind === 'accepted' && b.answerIndex).toBe(1);
    const a = matchAnswer('a hepatitis A', Q);
    expect(a.kind === 'accepted' && a.answerIndex).toBe(2);
    expect(matchAnswer('Hepatitis B', Q).kind).not.toBe('accepted');
  });
});

describe('near misses', () => {
  it('accepts misspellings that drop the generic word', () => {
    expect(accepted('cushings syndrom')).toBe("Cushing's syndrome");
    expect(accepted('cushing')).toBe("Cushing's syndrome");
  });
  it('offers "Did you mean" for answers just past the spelling limit', () => {
    const r = m('fiochromocytomma');
    expect(r.kind).toBe('ambiguous');
    if (r.kind === 'ambiguous') expect(HTN.answers[r.options[0]].canonicalAnswer).toBe('Phaeochromocytoma');
  });
  it('does not suggest across meaning-changing pairs', () => {
    expect(m('hypothyroidsm').kind).not.toBe('accepted');
  });
});

describe('partial answers', () => {
  const Q = { ...HTN, id: 'TEST-0010', answers: [
    { ...HTN.answers[0], canonicalAnswer: 'Social health insurance', aliases: [] },
    { ...HTN.answers[1], canonicalAnswer: 'Health and Social Care Act', aliases: [] },
    { ...HTN.answers[2], canonicalAnswer: 'Rio Declaration on Social Determinants', aliases: [] },
  ], incorrectAnswers: [], vagueAnswers: [] };
  it('says "too general" for a loose shared word instead of listing the answers', () => {
    expect(matchAnswer('social', Q).kind).toBe('vague');
  });
});

describe('hyphenated short words', () => {
  const Q = { ...HTN, id: 'TEST-0011', answers: [{ ...HTN.answers[0], canonicalAnswer: 'X-ray', aliases: [] }], incorrectAnswers: [], vagueAnswers: [] };
  it('accepts "xray" and "x ray" for X-ray', () => {
    expect(matchAnswer('xray', Q).kind).toBe('accepted');
    expect(matchAnswer('x ray', Q).kind).toBe('accepted');
  });
});

describe('how players phrase answers', () => {
  const BLEED = {
    ...HTN,
    id: 'TEST-BLEED',
    question: 'Name a cause of serious bleeding',
    answers: [
      { canonicalAnswer: 'Stomach ulcer', aliases: ['Peptic ulcer'], tier: 'Student' as const, points: 30, darkHorse: false },
      { canonicalAnswer: 'Postpartum haemorrhage', aliases: ['PPH'], tier: 'Student' as const, points: 30, darkHorse: false },
      { canonicalAnswer: 'Liver failure', aliases: ['Liver disease'], tier: 'Foundation' as const, points: 45, darkHorse: false },
    ],
    incorrectAnswers: [],
    vagueAnswers: [],
  };
  const hit = (s: string) => { const r = matchAnswer(s, BLEED); return r.kind === 'accepted' ? BLEED.answers[r.answerIndex].canonicalAnswer : r.kind; };
  it('drops severity words like ruptured, bleeding or massive', () => {
    expect(hit('Massive PPH')).toBe('Postpartum haemorrhage');
    expect(hit('Bleeding peptic ulcer')).toBe('Stomach ulcer');
  });
  it('swaps organ words like gastric and stomach', () => {
    expect(hit('Gastric ulcer')).toBe('Stomach ulcer');
    expect(hit('Ruptured gastric ulcer')).toBe('Stomach ulcer');
    expect(hit('Hepatic failure')).toBe('Liver failure');
  });
  it('does not accept a loose leftover word', () => {
    expect(hit('Ruptured liver')).not.toBe('Liver failure');
    expect(hit('Liver')).toBe('vague');
    expect(hit('Liver disease')).toBe('Liver failure');
  });
  it('spells out shorthand, but only to answers on the list', () => {
    expect(hit('PUD')).toBe('Stomach ulcer');
    expect(hit('Bleeding PUD')).toBe('Stomach ulcer');
    expect(hit('RTA')).toBe('unrecognized');
  });
  it('accepts the distinctive part of one answer, asks when two fit', () => {
    const Q = { ...BLEED, answers: [
      ...BLEED.answers,
      { canonicalAnswer: 'Graves disease', aliases: [], tier: 'Student' as const, points: 30, darkHorse: false },
      { canonicalAnswer: 'Acute pancreatitis', aliases: [], tier: 'Student' as const, points: 30, darkHorse: false },
      { canonicalAnswer: 'Chronic pancreatitis', aliases: [], tier: 'Student' as const, points: 30, darkHorse: false },
      { canonicalAnswer: 'Ruptured liver cancer', aliases: [], tier: 'Student' as const, points: 30, darkHorse: false },
    ] };
    const r = (s: string) => matchAnswer(s, Q);
    expect(r('Graves')).toMatchObject({ kind: 'accepted', answerIndex: 3 });
    expect(r('Pancreatitis').kind).toBe('ambiguous');
    expect(r('Ruptured liver').kind).not.toBe('accepted');
  });
  it('copes with words that look like built-in names', () => {
    for (const w of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) expect(() => matchAnswer(w, BLEED)).not.toThrow();
  });
});
