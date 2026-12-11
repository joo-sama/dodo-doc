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
