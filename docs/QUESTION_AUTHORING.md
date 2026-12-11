# Writing questions for Dodo Doc

This guide is for anyone adding questions, including another AI you ask to write a batch.
You can paste the whole file into a chat with any AI and ask for questions "in this format".

## Where questions live

- Built-in bank: `src/data/questions/*.json`. Any `.json` file in that folder is picked up
  automatically at build time. No code changes are needed.
- From inside the app: **Settings → Import questions** (upload a file or paste JSON). Imported
  questions are kept in your browser and survive app updates.

Check a file before adding it: `npm run validate` (or `node scripts/validate-questions.ts path/to/file.json`).

## File format

```json
{
  "bank": "Short name for this batch",
  "version": 1,
  "questions": [ { ...question... } ]
}
```

A plain array of questions is also accepted.

## Question format

```json
{
  "id": "CARD-0001",
  "question": "Name a cause of secondary hypertension.",
  "specialty": "Internal Medicine",
  "subspecialty": "Cardiology",
  "tags": ["Hypertension", "Endocrinology"],
  "questionType": "Aetiology",
  "difficulty": "Intermediate",
  "answers": [
    {
      "canonicalAnswer": "Chronic kidney disease",
      "aliases": ["CKD", "Chronic renal disease", "Chronic renal failure"],
      "tier": "Student",
      "points": 10,
      "darkHorse": false,
      "explanation": "Sodium and water retention plus RAAS activation raise blood pressure."
    },
    {
      "canonicalAnswer": "Liddle syndrome",
      "aliases": [],
      "tier": "Professor",
      "points": 100,
      "darkHorse": true,
      "darkHorseNote": "A single-gene ENaC gain-of-function disorder that mimics hyperaldosteronism with low aldosterone.",
      "explanation": "Autosomal dominant ENaC overactivity causes sodium retention, hypokalaemia and low renin and aldosterone."
    }
  ],
  "incorrectAnswers": [
    {
      "answer": "Essential hypertension",
      "aliases": ["Primary hypertension"],
      "explanation": "Essential hypertension is primary by definition, not secondary."
    }
  ],
  "vagueAnswers": [
    { "term": "Kidney disease", "prompt": "Which kidney disease? Name a specific renal cause." }
  ],
  "hint": "Think kidney, adrenal, vascular and endocrine.",
  "explanation": "Secondary hypertension has an identifiable cause; suspect it in young patients, resistant hypertension or hypokalaemia.",
  "references": [{ "title": "NICE guideline NG136: Hypertension in adults" }],
  "reviewStatus": "Unreviewed",
  "lastReviewed": null
}
```

### Allowed values

| Field | Allowed values |
|---|---|
| `specialty` | Anatomy, Physiology, Biochemistry & Genetics, Pathology, Microbiology, Pharmacology, Internal Medicine, Surgery, Paediatrics, Obstetrics & Gynaecology, Psychiatry, Ophthalmology, Otorhinolaryngology, Anaesthesia & Critical Care, Emergency Medicine, Community Medicine, Forensic Medicine & Ethics, Radiology |
| `subspecialty` | Free text, for example Cardiology, Neonatology, Parasitology, Gross Anatomy |
| `questionType` | Aetiology, Clinical features, Complications, Associations, Pharmacology, Anatomy, Investigations, Clinical scenario, Management, Classification, Mechanism, Other |
| `difficulty` | Basic, Intermediate, Advanced |
| `tier` / `points` | Student 10, Foundation 25, Registrar 50, Consultant 75, Professor 100. Points must match the tier. |
| `reviewStatus` | Unreviewed, Needs correction, Reviewed, Disabled |
| `id` | 2–8 capital letters or digits, a hyphen, then a number, for example `PAED-0042`. It must be unique across the whole bank. |

## Rules for good questions

1. **Open-ended, with several valid answers.** Aim for 5–20 accepted answers. Don't invent answers
   to reach a number. A question with 4 solid answers is better than one padded to 10.
2. **Spread the tiers.** The tier says how obscure the answer is, not how often the condition occurs.
   Student = the first answer most students give. Foundation = common but less obvious.
   Registrar = needs real knowledge. Consultant = specialist-level. Professor = rare, specific and
   impressive. Most questions should have at least one Student and one Consultant or Professor answer.
3. **Rare answer answers** (`darkHorse: true`) must be Professor tier and genuinely surprising but
   correct. Use them in roughly one question in three, and at most one per question. Add a
   `darkHorseNote` saying why the answer is interesting.
4. **Aliases.** The matcher already handles capitals, British and American spelling (ae/e, oe/e,
   our/or, tre/ter, ise/ize, sulph/sulf), plurals, possessives (Crohn's/Crohns/Crohn), hyphens,
   word order, Roman numerals (type I = type 1) and small typos. Aliases are only needed for real
   synonyms, abbreviations (MI, SLE, TB), eponym or non-eponym names, and brand or older names.
   One term must not appear under two different answers.
5. **Avoid overlapping answers.** Don't accept both "Hyperparathyroidism" and
   "Primary hyperparathyroidism" in the same question. If a generic term is too vague, put it in
   `vagueAnswers` with a prompt asking for more detail.
6. **Incorrect answers.** Add 1–4 common misconceptions with a short, careful explanation of why
   they don't fit. Don't overstate. Write "not classically associated", not "never causes".
7. **Explanations.** Keep each answer explanation to one sentence of about 25 words or fewer.
   Keep the general explanation to 1–3 sentences.
8. **British terminology first**, with American equivalents as aliases where the spelling rules
   above don't already cover them (for example Paracetamol / Acetaminophen, Adrenaline / Epinephrine).
9. **Nigeria and sub-Saharan Africa matter.** Include malaria, sickle cell disease, TB, HIV, Lassa
   fever, typhoid, schistosomiasis, onchocerciasis, Burkitt lymphoma, rheumatic heart disease and
   similar topics where relevant. Where guidelines differ by country, say whose guideline in
   `jurisdiction`, for example "Nigeria NPI schedule" or "WHO 2023".
10. **References must be real.** Use a reference only if it certainly exists. Don't make up URLs,
    page numbers or guideline codes. Naming a well-known textbook or guideline family is fine, for
    example "Kumar & Clark's Clinical Medicine" or "WHO Guidelines for malaria". An empty list is
    better than a made-up reference.
11. **Honesty.** AI-written questions must stay `"reviewStatus": "Unreviewed"` with
    `"lastReviewed": null`. Only you should mark a question Reviewed, after checking it.
12. **Vary the wording.** Mix "Name a…", "Give one…", "Which… can cause…", short clinical vignettes
    and "A patient with…" formats.

## Daily prompts (category questions)

The Daily Challenge and Unlimited Play use **broad, quick-fire prompts** such as
"Name something a doctor wears or carries at work" or "Name a medical term
beginning with anti-". They differ from classic questions in a few ways:

- They set a `category` field, one of the daily themes listed in
  `CATEGORIES` in `src/engine/types.ts` (Hospital Life, Terminology, Anatomy,
  Heart & Circulation, Lungs & Breathing, Gut & Liver, Brain & Nerves,
  Infections, Drugs, Children, Women's Health, Surgery, Mind, Public Health,
  Eponyms & History, Blood & Cancer, Kidneys & Hormones, Skin, Eyes & ENT,
  Emergencies, Wildcard). Each day announces four categories and draws seven
  prompts from them (2-2-2-1).
- They should have **long answer lists**: at least 30 genuine answers, usually
  50-120. The validator warns below 20.
- Tiers mean **rarity**: Student = the obvious answers most people say first;
  Professor = obscure but definitely correct. Rough share 15/20/25/20/20%.
- Per-answer `explanation` is **optional** (add a short one for rarer answers
  when the link isn't obvious). Classic questions still need one per answer.
- "Rare answer" answers use the existing `darkHorse: true` flag plus a
  `darkHorseNote` fun fact, and must be Professor tier.
- `difficulty` is normally `"Basic"`; `incorrectAnswers` lists 3-6 plausible
  wrong answers.

Check a file with both:

```
node scripts/validate-questions.ts src/data/questions/<file>.json
node scripts/check-matching.ts src/data/questions/<file>.json
```

The second confirms every answer and alias is recognised as itself and no
listed incorrect answer is accepted.

## Vet cases (Call the vet)

Vet cases live in `src/data/vet/*.json` as a JSON array. Each case has an `id` (`VET-XXX-001`),
`specialty`, `stem` (2–5 sentences), `question`, exactly four `options`, `answer` (index 0–3)
and a short `explanation`. Check them with:

```
node scripts/validate-vet.ts
```

Keep the correct answer position balanced across A–D and make exactly one option clearly best.
