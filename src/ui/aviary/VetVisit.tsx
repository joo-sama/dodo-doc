/** "Call the vet": a case vignette with four options. Getting it right cures today's sick bird. */
import React, { useState } from 'react';
import { Modal, useSpell } from '../components.tsx';
import { useApp } from '../AppContext.tsx';
import { VET_CASES } from '../../data/vet.ts';
import { nextVetCase } from '../../engine/aviary.ts';
import { animalInfo, type AnimalId } from '../../engine/scoring.ts';
import { birdStem, type VetCase } from '../../engine/vet.ts';

/** Only cases that can be told about a bird. */
const CASES = VET_CASES.filter((c) => birdStem(c.stem, 'bird'));

const LETTERS = ['A', 'B', 'C', 'D'];

export function VetVisit({ bird, open, onClose, onCured }: { bird: AnimalId; open: boolean; onClose: () => void; onCured: () => void }) {
  const { data, today, updateAviary } = useApp();
  const spell = useSpell();
  const name = animalInfo(bird).name.toLowerCase();
  const pick = () => nextVetCase(CASES, data.meta.aviary?.seen ?? []);
  const [c, setC] = useState<VetCase | null>(() => pick());
  const [chosen, setChosen] = useState<number | null>(null);

  function answer(i: number) {
    if (!c || chosen != null) return;
    setChosen(i);
    const right = i === c.answer;
    updateAviary((a) => ({
      calls: a.calls + 1,
      seen: [...a.seen.filter((id) => id !== c.id), c.id].slice(-Math.max(1, CASES.length - 1)),
      ...(right ? { cures: a.cures + 1, cured: [...a.cured.filter((d) => d !== today), today].slice(-60), firstCureAt: a.firstCureAt ?? Date.now() } : {}),
    }));
    if (right) onCured();
  }
  function another() {
    setChosen(null);
    setC(pick());
  }

  const right = c != null && chosen === c.answer;
  return (
    <Modal open={open} onClose={onClose} title="The vet is here 🩺">
      {!c ? (
        <p className="muted">The vet is out on another call. Try again later.</p>
      ) : (
        <div className="vet">
          <p className="small muted" style={{ marginTop: 0 }}>Your {name} is unwell. Read the vet’s notes and pick the answer to treat it.</p>
          <div className="vet-spec">{c.specialty}</div>
          <p className="vet-stem">{spell(birdStem(c.stem, name) ?? c.stem)}</p>
          <p className="vet-q">{spell(c.question)}</p>
          <div className="vet-options">
            {c.options.map((o, i) => {
              const cls = chosen == null ? '' : i === c.answer ? 'right' : i === chosen ? 'wrong' : 'dim';
              return (
                <button key={i} className={`vet-opt ${cls}`} onClick={() => answer(i)} disabled={chosen != null} aria-pressed={chosen === i}>
                  <span className="vet-letter">{LETTERS[i]}</span>
                  <span>{spell(o)}</span>
                </button>
              );
            })}
          </div>
          {chosen != null && (
            <div className={`vet-result ${right ? 'ok' : 'no'} anim-pop`} role="status">
              <strong>{right ? `Your ${name} is cured! 💚` : `Not quite. The answer is ${LETTERS[c.answer]}.`}</strong>
              <p className="small" style={{ margin: '6px 0 0' }}>{spell(c.explanation)}</p>
            </div>
          )}
          {chosen != null && (
            <div className="row mt">
              {right ? (
                <button className="btn primary block" onClick={onClose}>Back to the aviary</button>
              ) : (
                <>
                  <button className="btn primary" onClick={another}>Try another case</button>
                  <button className="btn" onClick={onClose}>Later</button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
