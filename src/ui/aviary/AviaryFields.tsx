/**
 * The aviary as a row of fields you swipe through. Each field holds up to
 * FIELD_CAPACITY birds; a new field opens when the last one is full.
 */
import React, { useRef, useState } from 'react';
import { AviaryScene, FIELD_CAPACITY, type FieldBird } from './AviaryScene.tsx';

export interface AviaryFieldsProps {
  birds: FieldBird[];
  sick: string | null;
  onSickTap: () => void;
  onFed: () => void;
  celebrate?: { key: string; n: number } | null;
  reducedMotion?: boolean;
  capacity?: number;
  empty?: React.ReactNode;
}

export function fieldsOf<T>(birds: T[], capacity = FIELD_CAPACITY): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < birds.length; i += capacity) out.push(birds.slice(i, i + capacity));
  return out.length ? out : [[]];
}

export function AviaryFields({ birds, sick, onSickTap, onFed, celebrate, reducedMotion, capacity = FIELD_CAPACITY, empty }: AviaryFieldsProps) {
  const fields = fieldsOf(birds, capacity);
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (i: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: reducedMotion ? 'auto' : 'smooth' });
  };
  return (
    <div>
      <div
        ref={strip}
        className="aviary-strip"
        onScroll={(e) => { const el = e.currentTarget; setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}
        aria-roledescription="carousel"
      >
        {fields.map((f, i) => (
          <div key={i} className="aviary-frame aviary-page" aria-label={`Field ${i + 1} of ${fields.length}`}>
            <AviaryScene
              birds={f}
              sick={sick && f.some((b) => b.key === sick) ? sick : null}
              onSickTap={onSickTap}
              onFed={onFed}
              celebrate={celebrate && f.some((b) => b.key === celebrate.key) ? celebrate : null}
              reducedMotion={reducedMotion}
            />
            {!birds.length && empty}
          </div>
        ))}
      </div>
      {fields.length > 1 && (
        <div className="aviary-dots" role="tablist" aria-label="Fields">
          {fields.map((_, i) => (
            <button key={i} role="tab" aria-selected={i === at} aria-label={`Field ${i + 1}`} className={i === at ? 'on' : ''} onClick={() => go(i)} />
          ))}
          <span className="aviary-dots-label">Field {at + 1} of {fields.length} · swipe</span>
        </div>
      )}
    </div>
  );
}
