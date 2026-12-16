/**
 * Shorthand that healthcare workers type, and what it stands for.
 * Used only as a fallback: an expansion counts only if it is on that question's own list,
 * so an abbreviation can never earn an answer the question doesn't have.
 * Keys are lower case; several meanings are allowed (the question decides which one fits).
 */
export const SHORTHAND: Record<string, string[]> = {
  // Injury and emergencies
  rta: ['Road traffic accident'], rtc: ['Road traffic collision', 'Road traffic accident'], mva: ['Motor vehicle accident', 'Road traffic accident'],
  gsw: ['Gunshot wound'], tbi: ['Traumatic brain injury'], nai: ['Non-accidental injury'],
  ards: ['Acute respiratory distress syndrome'], arf: ['Acute renal failure', 'Acute kidney injury'], aki: ['Acute kidney injury'],
  ckd: ['Chronic kidney disease'], esrd: ['End-stage renal disease', 'End-stage kidney disease'],
  dka: ['Diabetic ketoacidosis'], hhs: ['Hyperosmolar hyperglycaemic state'], hypo: ['Hypoglycaemia'],
  cpr: ['Cardiopulmonary resuscitation'], rosc: ['Return of spontaneous circulation'],
  // Heart and vessels
  mi: ['Myocardial infarction', 'Heart attack'], ami: ['Acute myocardial infarction', 'Myocardial infarction'],
  stemi: ['ST-elevation myocardial infarction'], nstemi: ['Non-ST-elevation myocardial infarction'],
  acs: ['Acute coronary syndrome'], ihd: ['Ischaemic heart disease'], cad: ['Coronary artery disease'], chd: ['Coronary heart disease'],
  ccf: ['Congestive cardiac failure', 'Heart failure'], chf: ['Congestive heart failure', 'Heart failure'], hf: ['Heart failure'],
  af: ['Atrial fibrillation'], afib: ['Atrial fibrillation'], vf: ['Ventricular fibrillation'], vt: ['Ventricular tachycardia'],
  svt: ['Supraventricular tachycardia'], htn: ['Hypertension'], hbp: ['High blood pressure', 'Hypertension'],
  dvt: ['Deep vein thrombosis'], pe: ['Pulmonary embolism'], vte: ['Venous thromboembolism'],
  aaa: ['Abdominal aortic aneurysm'], pvd: ['Peripheral vascular disease'], pad: ['Peripheral arterial disease'],
  asd: ['Atrial septal defect'], vsd: ['Ventricular septal defect'], pda: ['Patent ductus arteriosus'], tof: ['Tetralogy of Fallot'],
  rhd: ['Rheumatic heart disease'], ie: ['Infective endocarditis'], hocm: ['Hypertrophic obstructive cardiomyopathy'],
  ecg: ['Electrocardiogram'], ekg: ['Electrocardiogram'], echo: ['Echocardiogram'],
  // Lungs
  copd: ['Chronic obstructive pulmonary disease'], tb: ['Tuberculosis'], ptb: ['Pulmonary tuberculosis', 'Tuberculosis'],
  cap: ['Community-acquired pneumonia'], hap: ['Hospital-acquired pneumonia'], urti: ['Upper respiratory tract infection'],
  lrti: ['Lower respiratory tract infection'], osa: ['Obstructive sleep apnoea'], ild: ['Interstitial lung disease'],
  ptx: ['Pneumothorax'], cxr: ['Chest X-ray'],
  // Gut and liver
  pud: ['Peptic ulcer disease', 'Peptic ulcer'], gord: ['Gastro-oesophageal reflux disease'], gerd: ['Gastro-oesophageal reflux disease'],
  ibd: ['Inflammatory bowel disease'], ibs: ['Irritable bowel syndrome'], uc: ['Ulcerative colitis'], cd: ['Crohn disease'],
  ugib: ['Upper gastrointestinal bleeding'], lgib: ['Lower gastrointestinal bleeding'], gi: ['Gastrointestinal'],
  sbo: ['Small bowel obstruction'], nec: ['Necrotising enterocolitis'], hcc: ['Hepatocellular carcinoma'],
  nafld: ['Non-alcoholic fatty liver disease'], pbc: ['Primary biliary cholangitis'], psc: ['Primary sclerosing cholangitis'],
  ercp: ['Endoscopic retrograde cholangiopancreatography'], ogd: ['Oesophagogastroduodenoscopy'], hbv: ['Hepatitis B'], hcv: ['Hepatitis C'],
  // Kidneys and urine
  uti: ['Urinary tract infection'], bph: ['Benign prostatic hyperplasia'], pkd: ['Polycystic kidney disease'],
  adpkd: ['Autosomal dominant polycystic kidney disease', 'Polycystic kidney disease'], atn: ['Acute tubular necrosis'],
  // Hormones and metabolism
  dm: ['Diabetes mellitus'], t1dm: ['Type 1 diabetes'], t2dm: ['Type 2 diabetes'], pcos: ['Polycystic ovary syndrome'],
  siadh: ['Syndrome of inappropriate antidiuretic hormone secretion'], di: ['Diabetes insipidus'], tls: ['Tumour lysis syndrome'],
  // Brain and nerves
  cva: ['Stroke', 'Cerebrovascular accident'], tia: ['Transient ischaemic attack'], sah: ['Subarachnoid haemorrhage'],
  sdh: ['Subdural haematoma'], edh: ['Extradural haematoma'], ich: ['Intracerebral haemorrhage'], ms: ['Multiple sclerosis', 'Mitral stenosis'],
  gbs: ['Guillain-Barre syndrome', 'Group B streptococcus'], mnd: ['Motor neurone disease'], als: ['Amyotrophic lateral sclerosis'],
  icp: ['Intracranial pressure'], lp: ['Lumbar puncture'], ct: ['CT scan'], mri: ['MRI scan'],
  // Mind
  adhd: ['Attention deficit hyperactivity disorder'], ocd: ['Obsessive-compulsive disorder'],
  ptsd: ['Post-traumatic stress disorder'], gad: ['Generalised anxiety disorder'], mdd: ['Major depressive disorder', 'Depression'],
  bpad: ['Bipolar affective disorder', 'Bipolar disorder'],
  // Blood and cancer
  scd: ['Sickle cell disease'], sca: ['Sickle cell anaemia'], ida: ['Iron deficiency anaemia'], dic: ['Disseminated intravascular coagulation'],
  itp: ['Immune thrombocytopenia'], ttp: ['Thrombotic thrombocytopenic purpura'], hus: ['Haemolytic uraemic syndrome'],
  all: ['Acute lymphoblastic leukaemia'], aml: ['Acute myeloid leukaemia'], cll: ['Chronic lymphocytic leukaemia'], cml: ['Chronic myeloid leukaemia'],
  nhl: ['Non-Hodgkin lymphoma'], hl: ['Hodgkin lymphoma'], mm: ['Multiple myeloma'], vwd: ['Von Willebrand disease'],
  g6pd: ['G6PD deficiency'], ca: ['Cancer'],
  // Women, pregnancy and babies
  pph: ['Postpartum haemorrhage'], aph: ['Antepartum haemorrhage'], ectopic: ['Ectopic pregnancy'], pid: ['Pelvic inflammatory disease'],
  prom: ['Prelabour rupture of membranes'], pprom: ['Preterm prelabour rupture of membranes'], iugr: ['Intrauterine growth restriction'],
  fgr: ['Fetal growth restriction'], gdm: ['Gestational diabetes'], iud: ['Intrauterine device'], iucd: ['Intrauterine contraceptive device'],
  ocp: ['Oral contraceptive pill'], coc: ['Combined oral contraceptive pill'], cs: ['Caesarean section'], lscs: ['Lower segment caesarean section', 'Caesarean section'],
  svd: ['Spontaneous vaginal delivery'], fgm: ['Female genital mutilation'], hie: ['Hypoxic-ischaemic encephalopathy'],
  rds: ['Respiratory distress syndrome'], ttn: ['Transient tachypnoea of the newborn'], sids: ['Sudden infant death syndrome'],
  // Infections
  hiv: ['HIV'], aids: ['AIDS'], std: ['Sexually transmitted infection'], sti: ['Sexually transmitted infection'],
  mrsa: ['Methicillin-resistant Staphylococcus aureus'], hpv: ['Human papillomavirus'], ebv: ['Epstein-Barr virus'], cmv: ['Cytomegalovirus'],
  hsv: ['Herpes simplex virus'], vzv: ['Varicella zoster virus'], rsv: ['Respiratory syncytial virus'],
  // Drugs
  nsaid: ['NSAIDs'], nsaids: ['NSAIDs'], ppi: ['Proton pump inhibitor'], ppis: ['Proton pump inhibitors'], acei: ['ACE inhibitor'],
  arb: ['Angiotensin receptor blocker'], ssri: ['SSRI'], ocs: ['Oral corticosteroids'], doac: ['DOACs'], lmwh: ['Low-molecular-weight heparin'],
  pcm: ['Paracetamol'], apap: ['Paracetamol'], asa: ['Aspirin'], tpa: ['Alteplase'],
  // Lay words
  piles: ['Haemorrhoids'], bp: ['Blood pressure'], sugar: ['Diabetes'],
};
