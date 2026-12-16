/**
 * Layered answer recognition.
 *
 *  1. Normalisation (normalize.ts)
 *  2. Exact match on canonical answers
 *  3. Alias / abbreviation match (plus word-order and spacing variants)
 *  4. Fuzzy match (OSA distance) with strict guards for short terms,
 *     numbers and "contrast" prefixes (hyper/hypo etc.)
 *  5. Clarification for ambiguous or vague input
 *  6. Unrecognised-answer handling (distinct from known-incorrect)
 */
import type { Question, IncorrectAnswer } from './types.ts';
import { SHORTHAND } from './shorthand.ts';
import { clean, compactKey, contentTokens, normalize, sortedKey } from './normalize.ts';
import { osaDistance } from './distance.ts';

export const MAX_INPUT_LENGTH = 120;

export type MatchVia = 'exact' | 'alias' | 'variant' | 'fuzzy' | 'clarified';

export type MatchResult =
  | { kind: 'accepted'; answerIndex: number; via: MatchVia; matchedTerm: string }
  | { kind: 'incorrect'; incorrect: IncorrectAnswer }
  | { kind: 'ambiguous'; options: number[]; message: string }
  | { kind: 'vague'; message: string }
  | { kind: 'multiple'; message: string }
  | { kind: 'unrecognized'; message: string; knownTerm: boolean }
  | { kind: 'empty' }
  | { kind: 'tooLong' };

interface Entry {
  answerIndex: number;
  term: string;
  key: string;
  sorted: string;
  compact: string;
  loose: string;
  tokens: string[];
  abbreviation: boolean;
}

/** Pairs of word parts that flip meaning while looking alike. */
const CONTRAST_PAIRS: [string, string][] = [
  ['hyper', 'hypo'],
  ['enophthalm', 'exophthalm'],
  ['ostomy', 'otomy'],
  ['esotrop', 'exotrop'],
  ['esophor', 'exophor'],
  ['hypertropia', 'hypermetropia'],
  ['metatars', 'metacarp'],
  ['resection', 'recession'],
  ['upper', 'lower'],
  ['internal', 'external'],
  ['inner', 'outer'],
  ['first', 'second'],
  ['second', 'third'],
  ['third', 'fourth'],
  ['fourth', 'fifth'],
  ['hyper', 'hyp'],
  ['infrequent', 'frequent'],
  ['unruptured', 'ruptured'],
  ['triceps', 'biceps'],
  ['medius', 'maximus'], ['minimus', 'maximus'], ['medius', 'minimus'],
  ['entropion', 'ectropion'],
  ['bilaminar', 'trilaminar'],
  ['stapedius', 'trapezius'],
  ['near', 'far'], ['short', 'long'],
  ['sixth', 'seventh'], ['seventh', 'eighth'], ['eighth', 'ninth'], ['ninth', 'tenth'], ['tenth', 'eleventh'], ['eleventh', 'twelfth'], ['tenth', 'twelfth'],
  ['carcinoma', 'sarcoma'],
  ['inter', 'intra'],
  ['ante', 'anti'],
  ['pre', 'post'],
  ['mellitus', 'insipidus'],
  ['ileum', 'ilium'],
  ['ileo', 'ilio'],
  ['ileal', 'iliac'],
  ['micro', 'macro'],
  ['brady', 'tachy'],
  ['hemi', 'hemo'],
  ['itis', 'osis'],
  ['plasia', 'trophy'],
  ['ectomy', 'otomy'],
  ['ectomy', 'ostomy'],
  ['lateral', 'medial'],
  ['afferent', 'efferent'],
  ['anterior', 'posterior'],
  ['superior', 'inferior'],
  ['primary', 'secondary'],
  ['secondary', 'tertiary'],
  ['acute', 'chronic'],
  ['mono', 'poly'],
  ['uni', 'bi'],
  ['endo', 'exo'],
  ['emia', 'uria'],
  ['kalemia', 'natremia'],
  ['calcemia', 'kalemia'],
  ['philia', 'phobia'],
  ['sinus', 'sinusitis'],
  ['venous', 'arterial'],
  ['vein', 'artery'],
  ['infra', 'supra'],
  ['sub', 'supra'],
  ['dys', 'dis'],
  ['retro', 'pro'],
  ['ana', 'para'],
];

const LOOSE_WORDS = new Set(['disease', 'syndrome', 'disorder', 'condition', 'infection', 'deficiency']);

function looseKey(tokens: string[]): string {
  const t = tokens.filter((x) => !LOOSE_WORDS.has(x));
  return (t.length ? t : tokens).join(' ');
}

function makeEntry(term: string, answerIndex: number): Entry | null {
  const key = normalize(term);
  if (!key) return null;
  const toks = contentTokens(term);
  const raw = term.trim();
  const abbreviation =
    // Short single words ("ECG", "BCG") are abbreviations; a hyphenated word like "X-ray" isn't.
    (!/[\s-]/.test(raw) && raw.length <= 5) || (/^[A-Z0-9-]+$/.test(raw.replace(/\s/g, '')) && raw.length <= 8);
  return { answerIndex, term, key, sorted: sortedKey(term), compact: compactKey(term), loose: looseKey(toks), tokens: toks, abbreviation };
}

const indexCache = new WeakMap<Question, Entry[]>();

export function questionEntries(q: Question): Entry[] {
  let e = indexCache.get(q);
  if (!e) {
    e = [];
    q.answers.forEach((a, i) => {
      for (const t of [a.canonicalAnswer, ...a.aliases]) {
        const en = makeEntry(t, i);
        if (en) e!.push(en);
      }
    });
    indexCache.set(q, e);
  }
  return e;
}

/** Global lexicon: every known term across the bank (answers and known-incorrect). */
export interface Lexicon {
  keys: Map<string, string>; // normalised key -> display term
  byLength: Map<number, string[]>;
}

function lexiconTerms(q: Question): string[] {
  const out: string[] = [];
  for (const a of q.answers) out.push(a.canonicalAnswer, ...a.aliases);
  for (const w of q.incorrectAnswers) out.push(w.answer, ...(w.aliases ?? []));
  for (const v of q.vagueAnswers ?? []) out.push(v.term, ...(v.aliases ?? []));
  return out;
}

function addTerm(lex: Lexicon, t: string) {
  const k = normalize(t);
  if (!k || lex.keys.has(k)) return;
  lex.keys.set(k, t);
  const arr = lex.byLength.get(k.length);
  if (arr) arr.push(k);
  else lex.byLength.set(k.length, [k]);
}

export function buildLexicon(questions: Question[]): Lexicon {
  const lex: Lexicon = { keys: new Map(), byLength: new Map() };
  for (const q of questions) for (const t of lexiconTerms(q)) addTerm(lex, t);
  return lex;
}

/**
 * A lexicon that builds itself in small slices during idle time, so a large
 * bank doesn't delay start-up. Reading it before it is finished completes the
 * remaining work synchronously, so results are always identical to buildLexicon.
 */
export function lazyLexicon(questions: Question[], schedule: (fn: () => void) => void = (fn) => setTimeout(fn, 16)): Lexicon {
  const lex: Lexicon = { keys: new Map(), byLength: new Map() };
  let i = 0;
  const step = (budget: number) => {
    const end = Math.min(questions.length, i + budget);
    for (; i < end; i++) for (const t of lexiconTerms(questions[i])) addTerm(lex, t);
  };
  const finish = () => step(Infinity);
  const pump = () => {
    step(40);
    if (i < questions.length) schedule(pump);
  };
  schedule(pump);
  return {
    get keys() { finish(); return lex.keys; },
    get byLength() { finish(); return lex.byLength; },
  };
}

/** Allowed edit distance for a stored term of this normalised length. */
export function fuzzyThreshold(len: number): number {
  if (len <= 5) return 0;
  if (len <= 8) return 1;
  if (len <= 14) return 2;
  return 3;
}

function digits(s: string): string {
  return (s.match(/\d+/g) ?? []).join(',');
}

/** True when the two strings differ by a meaning-changing contrast pair. */
export function contrastConflict(a: string, b: string): boolean {
  for (const [x, y] of CONTRAST_PAIRS) {
    const ax = hasPart(a, x), ay = hasPart(a, y), bx = hasPart(b, x), by = hasPart(b, y);
    if ((ax && !ay && by && !bx) || (ay && !ax && bx && !by)) return true;
  }
  return false;
}

function hasPart(s: string, part: string): boolean {
  // "hyp" should not fire on "hyper"/"hypo" words, it is for "hypertension" vs "hypotension" style roots.
  if (part === 'hyp') return /\bhyp(?!er|o)/.test(s);
  if (part === 'frequent' || part === 'ruptured') return new RegExp(`\\b${part}`).test(s);
  return s.includes(part);
}

const SEPARATORS = /\s*(?:,|;|\/|\band\b|\bor\b|\bplus\b|&|\+)\s*/i;

/**
 * Match a free-text answer against one question.
 * Pure function: no side effects, safe to call repeatedly.
 */
export function matchAnswer(input: string, q: Question, lexicon?: Lexicon): MatchResult {
  const raw = (input ?? '').trim();
  if (!raw || !clean(raw)) return { kind: 'empty' };
  if (raw.length > MAX_INPUT_LENGTH) return { kind: 'tooLong' };

  const whole = matchSingle(raw, q, lexicon);
  if (whole.kind === 'accepted' || whole.kind === 'incorrect') return whole;

  // Multiple answers typed at once ("SLE, sarcoidosis")
  if (SEPARATORS.test(raw)) {
    const parts = raw.split(SEPARATORS).map((p) => p.trim()).filter((p) => clean(p).length > 0);
    if (parts.length >= 2) {
      const hits = parts.map((p) => matchSingle(p, q, lexicon));
      const recognised = hits.filter((h) => h.kind === 'accepted' || h.kind === 'incorrect' || h.kind === 'ambiguous');
      if (recognised.length >= 2 || (recognised.length >= 1 && parts.length >= 2 && hits.some((h) => h.kind === 'accepted'))) {
        return { kind: 'multiple', message: 'Looks like more than one answer. Submit just one at a time.' };
      }
    }
  }
  // Nothing found: retry the way players often phrase things ("Ruptured ectopic", "Gastric ulcer" for "Stomach ulcer").
  if (whole.kind === 'unrecognized' || (whole.kind === 'vague' && whole.message === TOO_GENERAL)) {
    let suggestion: MatchResult | null = null;
    for (const v of phrasingVariants(raw)) {
      const r = matchSingle(v, q, lexicon);
      // A listed term, or a close variant of one when the rewrite still has 2+ words; never a single leftover word.
      if (r.kind === 'accepted' && (r.via === 'exact' || r.via === 'alias' || (r.via === 'variant' && contentTokens(v).length >= 2))) return { ...r, via: 'variant' };
      if (r.kind === 'ambiguous' && !suggestion) suggestion = r;
    }
    if (suggestion) return suggestion;
  }
  return whole;
}

/** Organ and tissue words that need more than "disease" or "infection" added to be an answer. */
const BODY_WORDS = new Set(['liver', 'kidney', 'heart', 'lung', 'brain', 'bowel', 'skin', 'eye', 'bone', 'blood', 'thyroid', 'stomach', 'gut', 'joint', 'muscle', 'nerve', 'ear', 'breast', 'prostate', 'bladder', 'pancrea', 'pancreas', 'spleen', 'adrenal', 'pituitary', 'ovary', 'ovarian', 'uterus', 'uterine', 'gum', 'tooth', 'dental', 'renal', 'hepatic', 'cardiac', 'pulmonary', 'gastric', 'neurological', 'psychiatric', 'mental', 'chest', 'head', 'back', 'foot', 'leg', 'arm', 'hand']);
/** Generic words a player may leave off a name ("Typhoid" for Typhoid fever). Spelled as normalised tokens. */
const FILLER_WORDS = new Set(['disease', 'syndrome', 'disorder', 'tumor', 'tumour', 'cancer', 'carcinoma', 'infection', 'deficiency', 'sex', 'gender', 'fever', 'virus', 'infestation', 'poisoning', 'condition', 'acute', 'chronic', 'nerve', 'muscle', 'artery', 'vein', 'test', 'sign', 'reflex', 'chart', 'manoeuvre', 'maneuver', 'gland', 'ligament', 'tendon']);
const DESCRIBING_WORDS = new Set(['ruptured', 'rupture', 'bleeding', 'massive', 'severe', 'major', 'significant', 'perforated', 'acute', 'chronic', 'large', 'small', 'left', 'right', 'upper', 'lower', 'primary', 'secondary', 'benign', 'malignant']);
/**
 * When the input and an answer share whole words ("Urine infection" / "Line infection"), only the
 * other words can carry a typo, so the allowance is set by their length: "urine" vs "line" gets none.
 * Returns undefined when no word is shared.
 */
function sharedWordThreshold(a: string[], b: string[]): number | undefined {
  const shared = a.filter((t) => b.includes(t));
  if (!shared.length) return undefined;
  const restA = a.filter((t) => !shared.includes(t)).join(' ');
  const restB = b.filter((t) => !shared.includes(t)).join(' ');
  if (!restA || !restB) return 0;
  return fuzzyThreshold(Math.max(restA.length, restB.length));
}
const TOO_GENERAL = 'Too general. Can you be more specific?';
/** Words that describe severity or a complication but don't change what the answer is. */
const QUALIFIERS = /\b(?:ruptured|rupture of(?: the)?|bleeding|massive|severe|major|significant|perforated|untreated|uncontrolled|complicated|recurrent)\b/gi;
/** Everyday and Latin-root words for the same organ. */
const ORGAN_SYNONYMS: [string, string][] = [
  ['gastric', 'stomach'], ['renal', 'kidney'], ['hepatic', 'liver'], ['cardiac', 'heart'], ['cerebral', 'brain'],
  ['pulmonary', 'lung'], ['intestinal', 'bowel'], ['ocular', 'eye'], ['cutaneous', 'skin'], ['carcinoma', 'cancer'],
];

/** Other ways of reading the same input: qualifiers dropped, shorthand spelled out, organ words swapped. */
export function phrasingVariants(raw: string): string[] {
  const out = new Set<string>();
  const stripped = raw.replace(QUALIFIERS, ' ').replace(/\s+/g, ' ').trim();
  const bases = stripped && stripped.toLowerCase() !== raw.toLowerCase() && clean(stripped) ? [raw, stripped] : [raw];
  const forms = new Set<string>(bases);
  for (const base of bases) {
    const words = base.split(/\s+/);
    words.forEach((w, i) => {
      const k = w.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const meaning of Object.prototype.hasOwnProperty.call(SHORTHAND, k) ? SHORTHAND[k] : []) {
        forms.add([...words.slice(0, i), meaning, ...words.slice(i + 1)].join(' '));
      }
    });
  }
  for (const form of forms) {
    out.add(form);
    for (const [a, b] of ORGAN_SYNONYMS) {
      for (const [from, to] of [[a, b], [b, a]]) {
        const re = new RegExp(`\\b${from}\\b`, 'gi');
        if (re.test(form)) out.add(form.replace(re, to));
      }
    }
  }
  out.delete(raw);
  return [...out];
}

function matchSingle(raw: string, q: Question, lexicon?: Lexicon): MatchResult {
  const entries = questionEntries(q);
  const key = normalize(raw);
  const sKey = sortedKey(raw);
  const cKey = compactKey(raw);
  const toks = contentTokens(raw);
  const lKey = looseKey(toks);

  // Layer 2 + 3: exact / alias.
  const exact = entries.find((e) => e.key === key);
  if (exact) {
    const canonical = q.answers[exact.answerIndex].canonicalAnswer;
    return { kind: 'accepted', answerIndex: exact.answerIndex, via: normalize(canonical) === key ? 'exact' : 'alias', matchedTerm: exact.term };
  }
  // Known incorrect answers (exact).
  for (const w of q.incorrectAnswers) {
    if ([w.answer, ...(w.aliases ?? [])].some((t) => normalize(t) === key || (lKey === key && looseKey(contentTokens(t)) === key))) return { kind: 'incorrect', incorrect: w };
  }
  // Vague answers.
  for (const v of q.vagueAnswers ?? []) {
    if ([v.term, ...(v.aliases ?? [])].some((t) => normalize(t) === key)) return { kind: 'vague', message: v.prompt };
  }
  // Word order and spacing variants.
  const variant = entries.filter((e) => (toks.length > 1 && e.sorted === sKey) || (!e.abbreviation && e.compact === cKey));
  const variantIdx = uniq(variant.map((e) => e.answerIndex));
  if (variantIdx.length === 1) return { kind: 'accepted', answerIndex: variantIdx[0], via: 'variant', matchedTerm: variant[0].term };

  // "Graves" for "Graves disease": only when the input itself omits the generic word.
  // A bare organ word ("Liver") is too general to stand for "Liver disease".
  if (lKey === key && !BODY_WORDS.has(lKey)) {
    const loose = entries.filter((e) => e.loose === lKey && e.key !== e.loose);
    const looseIdx = uniq(loose.map((e) => e.answerIndex));
    if (looseIdx.length === 1 && !(lexicon && lexicon.keys.has(key))) {
      return { kind: 'accepted', answerIndex: looseIdx[0], via: 'variant', matchedTerm: loose[0].term };
    }
    if (looseIdx.length > 1) return ambiguous(looseIdx, q);
  }

  const knownElsewhere = !!lexicon && lexicon.keys.has(key);

  // Layer 4: fuzzy (skipped when the input is itself a known, different term).
  if (!knownElsewhere && key.length >= 5) {
    let best = Infinity;
    let bestEntries: Entry[] = [];
    for (const e of entries) {
      if (e.abbreviation) continue;
      const th = sharedWordThreshold(toks, e.tokens) ?? fuzzyThreshold(e.key.length);
      if (th === 0) continue;
      if (digits(e.key) !== digits(key)) continue;
      // Short distinguishing tokens ("Kerley B lines", "type A") must match exactly.
      if (e.tokens.some((t) => t.length === 1 && !toks.includes(t)) || toks.some((t) => t.length === 1 && !e.tokens.includes(t))) continue;
      if (contrastConflict(key, e.key)) continue;
      // Also compare without generic words, so "guillian barre" finds "Guillain-Barré syndrome".
      // The shortened form gets the allowance for its own (shorter) length, so "fibroid" can't pass for "thyroid".
      const thLoose = fuzzyThreshold(Math.min(lKey.length, e.loose.length));
      const dLoose = e.loose !== e.key && thLoose > 0 ? osaDistance(lKey, e.loose, thLoose) : Infinity;
      const d = Math.min(osaDistance(key, e.key, th), osaDistance(cKey, e.compact, th), dLoose <= thLoose ? dLoose : Infinity);
      if (d > th) continue;
      if (d < best) {
        best = d;
        bestEntries = [e];
      } else if (d === best) bestEntries.push(e);
    }
    if (bestEntries.length) {
      const idx = uniq(bestEntries.map((e) => e.answerIndex));
      // Guard: input is at least as close to some other known term in the bank.
      const rival = lexicon ? closerLexiconTerm(key, best, bestEntries.map((e) => e.key), lexicon) : null;
      if (!rival) {
        if (idx.length === 1) return { kind: 'accepted', answerIndex: idx[0], via: 'fuzzy', matchedTerm: bestEntries[0].term };
        return ambiguous(idx, q);
      }
    }
  }

  // Misspelt known-incorrect answers ("gillian barre" where Guillain-Barré isn't accepted):
  // say why it isn't accepted rather than "not on our sheet".
  if (!knownElsewhere && key.length >= 5) {
    const wrong = nearIncorrect(key, cKey, lKey, q);
    if (wrong) return { kind: 'incorrect', incorrect: wrong };
  }

  // Layer 5: partial input ("hyperparathyroidism" for primary/secondary...).
  if (toks.length) {
    const partial = entries.filter((e) => e.tokens.length > toks.length && toks.every((t) => e.tokens.includes(t)));
    const idx = uniq(partial.map((e) => e.answerIndex));
    if (idx.length) {
      // The distinctive part of a single answer ("Graves" for Graves disease, "Wilms" for Wilms tumour):
      // accept it when the only words left out are generic ones like disease, syndrome or tumour.
      // If two or three answers fit that way ("Pancreatitis": acute or chronic), ask which one.
      // The player must have typed something distinctive, not just an organ and a describing word ("Ruptured liver").
      if (toks.some((t) => !BODY_WORDS.has(t) && !DESCRIBING_WORDS.has(t))) {
        const named = partial.filter((e) => e.tokens.every((t) => toks.includes(t) || FILLER_WORDS.has(t)));
        const namedIdx = uniq(named.map((e) => e.answerIndex));
        if (namedIdx.length === 1) return { kind: 'accepted', answerIndex: namedIdx[0], via: 'variant', matchedTerm: named[0].term };
        if (namedIdx.length >= 2 && namedIdx.length <= 3) return ambiguous(namedIdx, q);
      }
      // Only offer "Did you mean…?" when the player typed the main word and just one describing
      // word is missing ("hyperparathyroidism" → primary or secondary, "Kerley lines" → A or B).
      // A loose word ("social" → Social health insurance…) would just hand the answers over.
      const close = partial.filter((e) => e.tokens.length - toks.length === 1 && e.tokens[e.tokens.length - 1] === toks[toks.length - 1]);
      const closeIdx = uniq(close.map((e) => e.answerIndex));
      if (closeIdx.length === idx.length && closeIdx.length <= 3 && (closeIdx.length >= 2 || toks.length >= 2)) return ambiguous(closeIdx, q);
      return { kind: 'vague', message: TOO_GENERAL };
    }
  }

  // Layer 6: near misses. Offer "Did you mean ...?" and let the player pick.
  if (!knownElsewhere) {
    const near = suggestions(key, cKey, lKey, toks, entries);
    if (near.length) return ambiguous(near, q);
  }

  // Layer 7: unrecognised.
  return {
    kind: 'unrecognized',
    knownTerm: knownElsewhere,
    message: knownElsewhere
      ? 'Oops, that answer isn’t on our sheet.'
      : 'Oops, that answer isn’t on our sheet.',
  };
}

function ambiguous(idx: number[], q: Question): MatchResult {
  const names = idx.map((i) => q.answers[i].canonicalAnswer);
  const message =
    names.length === 1
      ? `Did you mean ${names[0]}?`
      : `Did you mean ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}?`;
  return { kind: 'ambiguous', options: idx, message };
}

/** Up to three answers a little further off than the fuzzy limit allows (one more edit). */
function suggestions(key: string, cKey: string, lKey: string, toks: string[], entries: Entry[]): number[] {
  if (key.length < 4) return [];
  const scored: { d: number; i: number }[] = [];
  for (const e of entries) {
    // Skip true acronyms (all capitals) but allow short words such as "Twins".
    if (e.abbreviation && !/[a-z]/.test(e.term)) continue;
    if (digits(e.key) !== digits(key)) continue;
    if (e.tokens.some((t) => t.length === 1 && !toks.includes(t)) || toks.some((t) => t.length === 1 && !e.tokens.includes(t))) continue;
    if (contrastConflict(key, e.key)) continue;
    const lim = fuzzyThreshold(Math.min(key.length, e.key.length)) + 1;
    const limLoose = fuzzyThreshold(Math.min(lKey.length, e.loose.length)) + 1;
    const dLoose = e.loose !== e.key ? osaDistance(lKey, e.loose, limLoose) : Infinity;
    const d = Math.min(
      osaDistance(key, e.key, lim),
      osaDistance(cKey, e.compact, lim),
      dLoose <= limLoose ? dLoose : Infinity,
    );
    if (d <= lim) { scored.push({ d, i: e.answerIndex }); continue; }
    // Sounds-alike: same consonants in the same order ("gulian bare" ~ "Guillain-Barré").
    // Same word stem ("stammer" ~ "Stammering", "smoker" ~ "Smoking").
    if (toks.length === 1 && e.tokens.length === 1 && key.length >= 5) {
      const stem = key.slice(0, Math.max(4, key.length - 2));
      if (e.key.startsWith(stem)) { scored.push({ d: lim + 1, i: e.answerIndex }); continue; }
    }
    const a = skeleton(lKey), b = skeleton(e.loose);
    if (a.length >= 4 && (a === b || (a.length >= 6 && osaDistance(a, b, 1) <= 1))) scored.push({ d: lim + 1, i: e.answerIndex });
  }
  scored.sort((a, b) => a.d - b.d);
  return uniq(scored.map((s) => s.i)).slice(0, 3);
}

/** A known-incorrect answer the input is a misspelling of (same leniency as suggestions). */
function nearIncorrect(key: string, cKey: string, lKey: string, q: Question): IncorrectAnswer | null {
  for (const w of q.incorrectAnswers) {
    for (const t of [w.answer, ...(w.aliases ?? [])]) {
      if (!/[a-z]/.test(t)) continue; // acronyms only match exactly
      const k = normalize(t), c = compactKey(t), l = looseKey(contentTokens(t));
      if (digits(k) !== digits(key) || contrastConflict(key, k)) continue;
      const lim = fuzzyThreshold(Math.min(key.length, k.length)) + 1;
      if (Math.min(osaDistance(key, k, lim), osaDistance(cKey, c, lim), osaDistance(lKey, l, lim)) <= lim) return w;
      const a = skeleton(lKey), b = skeleton(l);
      if (a.length >= 4 && (a === b || (a.length >= 6 && osaDistance(a, b, 1) <= 1))) return w;
    }
  }
  return null;
}

/** Consonant outline of a phrase: vowels and spaces dropped, doubled letters collapsed. */
function skeleton(s: string): string {
  return s.replace(/[aeiouy\s]/g, '').replace(/(.)\1+/g, '$1');
}

function uniq(a: number[]): number[] {
  return [...new Set(a)];
}

function closerLexiconTerm(key: string, best: number, own: string[], lex: Lexicon): string | null {
  for (let len = key.length - best; len <= key.length + best; len++) {
    for (const k of lex.byLength.get(len) ?? []) {
      if (own.includes(k)) continue;
      if (osaDistance(key, k, best) < best) return k;
    }
  }
  return null;
}
