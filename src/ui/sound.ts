/** Tiny synthesised sounds (Web Audio): no audio files to download. */
import type { Settings } from '../storage/model.ts';

let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.08) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, c.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

export type SoundName = 'correct' | 'incorrect' | 'countdown' | 'reward';

export function play(name: SoundName, s: Settings) {
  if (s.sound.muted || !s.sound[name]) return;
  if (name === 'correct') {
    tone(660, 0, 0.12);
    tone(880, 0.09, 0.18);
  } else if (name === 'incorrect') {
    tone(220, 0, 0.16, 'triangle', 0.06);
  } else if (name === 'countdown') {
    tone(990, 0, 0.06, 'sine', 0.05);
  } else if (name === 'reward') {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.1, 0.25, 'sine', 0.07));
  }
}

/** iOS needs a user gesture before audio can play. */
export function unlockAudio() {
  ac();
}
