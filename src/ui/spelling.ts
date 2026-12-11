/**
 * Display-only spelling conversion (British -> American). Matching always
 * accepts both, whatever the display setting.
 */
const RULES: [RegExp, string][] = [
  [/\b(an|h|leuk|isch|septic|hyperkal|hypokal|hypernatr|hyponatr|hypercalc|hypocalc|hyperglyc|hypoglyc|hypox|ur|bacter|vir|parasit|tox|hypovol|hypervol|thalass|lipid|proteinur|glycos|alkal|acid|hypomagnes|hypermagnes|hypophosphat|hyperphosphat|hyperuric|hyperlipid|hypoalbumin|polycyth|leukaem|uraem|vir|pyaem|hyperammon|hyperbilirubin|ketoacid|methaem|carboxyhaem|anaem)aemi/gi, '$1emi'],
  [/aemia/gi, 'emia'],
  [/haem/gi, 'hem'],
  [/Haem/g, 'Hem'],
  [/oedema/gi, 'edema'],
  [/oesophag/gi, 'esophag'],
  [/Oesophag/g, 'Esophag'],
  [/oestr/gi, 'estr'],
  [/paediatric/gi, 'pediatric'],
  [/Paediatric/g, 'Pediatric'],
  [/orthopaed/gi, 'orthoped'],
  [/gynaec/gi, 'gynec'],
  [/Gynaec/g, 'Gynec'],
  [/foet/gi, 'fet'],
  [/aetiolog/gi, 'etiolog'],
  [/Aetiolog/g, 'Etiolog'],
  [/diarrhoea/gi, 'diarrhea'],
  [/coeliac/gi, 'celiac'],
  [/caec/gi, 'cec'],
  [/anaesthe/gi, 'anesthe'],
  [/Anaesthe/g, 'Anesthe'],
  [/tumour/gi, 'tumor'],
  [/colour/gi, 'color'],
  [/behaviour/gi, 'behavior'],
  [/centre/gi, 'center'],
  [/fibre/gi, 'fiber'],
  [/litre/gi, 'liter'],
  [/isation/gi, 'ization'],
  [/sulph/gi, 'sulf'],
  [/phaeo/gi, 'pheo'],
  [/Phaeo/g, 'Pheo'],
  [/dyspnoea/gi, 'dyspnea'],
  [/apnoea/gi, 'apnea'],
  [/amenorrhoea/gi, 'amenorrhea'],
  [/gonorrhoea/gi, 'gonorrhea'],
  [/oesinophil|eosinophil/gi, 'eosinophil'],
];

export function displaySpelling(text: string, mode: 'british' | 'american'): string {
  if (mode === 'british' || !text) return text;
  let t = text;
  for (const [re, rep] of RULES) t = t.replace(re, rep);
  return t;
}
