import type { Question } from '../src/engine/types.ts';

export const HTN: Question = {
  id: 'TEST-0001',
  question: 'Name a cause of secondary hypertension.',
  specialty: 'Internal Medicine',
  subspecialty: 'Cardiology',
  tags: ['Hypertension'],
  questionType: 'Aetiology',
  difficulty: 'Intermediate',
  answers: [
    { canonicalAnswer: 'Chronic kidney disease', aliases: ['CKD', 'Chronic renal failure'], tier: 'Student', points: 10, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Renal artery stenosis', aliases: ['RAS'], tier: 'Foundation', points: 25, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Primary aldosteronism', aliases: ["Conn's syndrome", 'Primary hyperaldosteronism'], tier: 'Registrar', points: 50, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Phaeochromocytoma', aliases: [], tier: 'Consultant', points: 75, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Liddle syndrome', aliases: [], tier: 'Professor', points: 100, darkHorse: true, explanation: 'x' },
    { canonicalAnswer: 'Coarctation of the aorta', aliases: [], tier: 'Registrar', points: 50, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: "Cushing's syndrome", aliases: [], tier: 'Registrar', points: 50, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Primary hyperparathyroidism', aliases: [], tier: 'Consultant', points: 75, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Secondary hyperparathyroidism', aliases: [], tier: 'Consultant', points: 75, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Hyperthyroidism', aliases: [], tier: 'Foundation', points: 25, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Type 1 diabetes mellitus', aliases: ['T1DM'], tier: 'Foundation', points: 25, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Iron deficiency anaemia', aliases: ['IDA'], tier: 'Foundation', points: 25, darkHorse: false, explanation: 'test only' },
    { canonicalAnswer: 'Systemic lupus erythematosus', aliases: ['SLE', 'Lupus'], tier: 'Registrar', points: 50, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: "Graves' disease", aliases: [], tier: 'Foundation', points: 25, darkHorse: false, explanation: 'x' },
  ],
  incorrectAnswers: [{ answer: 'Essential hypertension', explanation: 'Primary, not secondary.' }],
  vagueAnswers: [{ term: 'Kidney disease', prompt: 'Which kidney disease?' }],
  explanation: 'x',
  references: [],
  reviewStatus: 'Unreviewed',
};

export const OTHER: Question = {
  ...HTN,
  id: 'TEST-0002',
  question: 'Name a cause of weight gain.',
  answers: [
    { canonicalAnswer: 'Hypothyroidism', aliases: [], tier: 'Student', points: 10, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Diabetes insipidus', aliases: [], tier: 'Student', points: 10, darkHorse: false, explanation: 'x' },
    { canonicalAnswer: 'Hypokalaemia', aliases: [], tier: 'Student', points: 10, darkHorse: false, explanation: 'x' },
  ],
  incorrectAnswers: [],
  vagueAnswers: [],
};
