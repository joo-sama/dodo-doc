/**
 * Layer 1 of answer recognition: input normalisation.
 *
 * Both the player's input and every stored answer/alias go through the same
 * pipeline, so spelling variants collapse to one "comparison key" while
 * clinically meaningful content (numbers, word stems, hyper/hypo prefixes)
 * is preserved.
 */

const STOP_WORDS = new Set(['the', 'an', 'of', 'in', 'with', 'due', 'to', 'by', 'from', 'on', 'for']);

/** Words that must survive stop-word stripping when they are the only content. */
const ROMAN: Record<string, string> = {
  i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10',
  xi: '11', xii: '12',
};

/** British -> common spelling, applied per word. Order matters. */
function canonSpelling(word: string): string {
  let w = word;
  // Diphthongs: anaemia/anemia, oedema/edema, foetus/fetus, coeliac/celiac
  w = w.replace(/ae/g, 'e').replace(/oe/g, 'e');
  // sulph-/sulf-
  w = w.replace(/sulph/g, 'sulf');
  // -our -> -or (tumour, colour, behaviour)
  w = w.replace(/our$/, 'or').replace(/ours$/, 'ors');
  // -tre -> -ter (centre, litre)
  w = w.replace(/([^aeiou])tre$/, '$1ter');
  // -ise/-yse -> -ize/-yze
  w = w.replace(/ise$/, 'ize').replace(/ising$/, 'izing').replace(/isation$/, 'ization');
  w = w.replace(/yse$/, 'yze');
  // -ogue -> -og (catalogue)
  w = w.replace(/ogue$/, 'og');
  // aluminium/aluminum
  if (w === 'aluminium') w = 'aluminum';
  // ph/f confusion is NOT collapsed (too lossy), except sulph above.
  return w;
}

/** Very light plural / possessive stemming (symmetric, so it only needs consistency). */
function stem(word: string): string {
  if (/^\d/.test(word)) return word;
  // "headache" and "headaches" both become "headach" (the -ches rule below drops "es").
  if (word.length > 4 && word.endsWith('che')) return word.slice(0, -1);
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && /(sses|xes|ches|shes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !/(ss|us|is|as|ys)$/.test(word)) return word.slice(0, -1);
  return word;
}

/**
 * Basic text clean-up: unicode, case, apostrophes, hyphens, punctuation,
 * whitespace. Keeps digits and the plus sign (e.g. "CD4+").
 */
export function clean(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip diacritics (Ménière -> Meniere)
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/'s\b/g, '') // possessive: crohn's -> crohn
    .replace(/s'(?=\s|$)/g, 's') // graves' -> graves
    .replace(/'/g, '')
    .replace(/[‐‑‒–—―-]/g, ' ') // hyphens -> space
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' plus ')
    .replace(/β/g, 'beta')
    .replace(/α/g, 'alpha')
    .replace(/γ/g, 'gamma')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Ordered normalised tokens, stop words kept (used for display-safe keys). */
export function tokens(input: string): string[] {
  return clean(input)
    .split(' ')
    .filter(Boolean)
    // Roman numerals become digits ("type II" = "type 2"), but not the X in "X-ray".
    .map((t, i, all) => (t === 'x' && all[i + 1]?.startsWith('ray') ? t : (Object.prototype.hasOwnProperty.call(ROMAN, t) ? ROMAN[t] : t)))
    .map(canonSpelling)
    .map(stem);
}

/** Content tokens: stop words removed unless that would leave nothing. */
export function contentTokens(input: string): string[] {
  let all = tokens(input);
  // A leading article is noise ("a phaeochromocytoma"), but a lone letter elsewhere
  // is meaningful ("Kerley A lines", "hepatitis A").
  if (all.length > 1 && all[0] === 'a') all = all.slice(1);
  const content = all.filter((t) => !STOP_WORDS.has(t));
  return content.length ? content : all;
}

/** Comparison key: content tokens joined in their original order. */
export function normalize(input: string): string {
  return contentTokens(input).join(' ');
}

/** Order-insensitive key ("type 1 diabetes" == "diabetes type 1"). */
export function sortedKey(input: string): string {
  return [...contentTokens(input)].sort().join(' ');
}

/** Key with spaces removed ("haemoglobin opathy" vs "haemoglobinopathy"). */
export function compactKey(input: string): string {
  return contentTokens(input).join('');
}
