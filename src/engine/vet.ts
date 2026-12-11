/** "Call the vet" case vignettes: single-best-answer MCQs that cure a sick bird. */
export interface VetCase {
  id: string;
  specialty: string;
  stem: string;
  question: string;
  options: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explanation: string;
}

export function validateVetCases(list: unknown[]): { valid: VetCase[]; errors: string[] } {
  const errors: string[] = [];
  const valid: VetCase[] = [];
  const ids = new Set<string>();
  const stems = new Set<string>();
  for (const [i, c] of list.entries()) {
    const v = c as any;
    const tag = v?.id ?? `#${i}`;
    const errs: string[] = [];
    if (typeof v?.id !== 'string' || !/^VET-[A-Z]{0,4}-?\d{3,4}$/.test(v.id)) errs.push('bad id');
    if (ids.has(v?.id)) errs.push('duplicate id');
    for (const k of ['specialty', 'stem', 'question', 'explanation']) if (typeof v?.[k] !== 'string' || !v[k].trim()) errs.push(`missing ${k}`);
    if (typeof v?.stem === 'string' && v.stem.length < 80) errs.push('stem too short');
    if (stems.has(v?.stem)) errs.push('duplicate stem');
    if (!Array.isArray(v?.options) || v.options.length !== 4 || v.options.some((o: unknown) => typeof o !== 'string' || !o.trim())) errs.push('need exactly 4 options');
    else if (new Set(v.options.map((o: string) => o.trim().toLowerCase())).size !== 4) errs.push('duplicate options');
    if (![0, 1, 2, 3].includes(v?.answer)) errs.push('answer must be 0-3');
    if (errs.length) errors.push(`${tag}: ${errs.join(', ')}`);
    else valid.push(v as VetCase);
    ids.add(v?.id);
    stems.add(v?.stem);
  }
  return { valid, errors };
}

/*
 * Vet cases are written about people. In the aviary the patient is your bird,
 * so the opening is rewritten: "A 19-year-old student in Ibadan has…" becomes
 * "Your kiwi (picture a 19-year-old student) has…". The clinical details are
 * kept; only the place is dropped. Cases that can't be framed this way (public
 * health, forensic, statistics, health-worker scenarios) are left out.
 */
const VERBS = 'delivers|reports|brings|plays|has|have|had|is|was|are|presents|develops|developed|becomes|wakes|passes|notices|collapses|complains|attends|books|requests|delivered|drank|took|stepped|vomits|feels|started|starts|takes|suddenly|gives|returns|arrives|comes|needs|lives|stopped|drinks|had';
const BOUNDARY = new RegExp(`\\s(?:${VERBS}|with|who|whose|weighing|living|on|at|taking)\\b|,`);
const PERSON = /\b(man|woman|boy|girl|baby|newborn|infant|student|trader|farmer|teacher|nurse|rider|primigravida|smoker|asthmatic|adult|driver|\d+(?:\.\d+)?-(?:year|month|week|day)-old)\b/;
const NOT_A_PATIENT = /\b(health worker|midwife|officer|mother|family of|parents|test|guests|cases|found dead|autopsy)\b|'s\s/i;
const PLACE = /\s(?:in|from)\s[A-Z][\w'’-]*(?:\s[A-Z][\w'’-]*)*(?:\sState)?(?:,\s[A-Z][\w'’-]*(?:\s[A-Z][\w'’-]*)*\sState)?/g;

export function birdStem(stem: string, birdName: string): string | null {
  // "Chinedu, a 35-year-old bus driver in Lagos, has…" / "Mrs Adeyemi, 46, has…"
  if (NOT_A_PATIENT.test(stem.slice(0, 40))) return null;
  const named = stem.match(/^((?:Mrs |Mr |Dr )?[A-Z][a-z]+), ([^,]{1,60}), (.*)$/s);
  if (named) {
    const desc = named[2].replace(PLACE, '').trim();
    return `Your ${birdName} (picture ${named[1]}, ${desc}) ${named[3]}`;
  }
  const m = stem.match(/^(An?)\s(.*)$/s);
  if (!m) return null;
  const rest = m[2];
  const b = rest.search(BOUNDARY);
  if (b <= 0 || b > 80) return null;
  let desc = rest.slice(0, b);
  let after = rest.slice(b);
  if (NOT_A_PATIENT.test(desc)) return null;
  // A place that runs on past a comma ("in Irrua, Edo State,"): take it out of what follows too.
  const tail = (desc + after).match(new RegExp(PLACE.source))?.[0];
  if (tail && (desc + after).indexOf(tail) + tail.length > desc.length) {
    const whole = (desc + after).replace(tail, '');
    const nb = whole.search(BOUNDARY);
    desc = whole.slice(0, nb);
    after = whole.slice(nb);
  }
  if (/\b(?:from|in) an?\s\w+$/.test(desc)) return null;
  after = after.replace(new RegExp(`^,\\s(?=(?:${VERBS})\\b)`), ' ');
  // Drop a place name at the end of the description ("student in Ibadan").
  desc = desc.replace(PLACE, '').replace(/\s(?:born|treated)$/, '').trim();
  if (!PERSON.test(desc)) return null;
  const article = /^(?:[aeiou]|8-|11-|18-|8\d-)/i.test(desc) ? 'an' : 'a';
  return `Your ${birdName} (picture ${article} ${desc})${after}`;
}
