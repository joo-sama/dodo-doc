/** Mini-game content types and loader (src/data/minigames/*.json). */
export interface StitchItem { id: string; clues: string[]; answer: string; aliases: string[]; explanation: string; specialty: string }
export interface OddsItem { id: string; question: string; answer: number; unit: string; min: number; max: number; tolerance: number; context: string; source: string; specialty: string }
export interface TriadItem { id: string; name: string; nameAliases: string[]; condition: string; components: { term: string; aliases: string[] }[]; explanation: string; specialty: string }
export interface ConnectionItem { id: string; terms: string[]; answer: string; aliases: string[]; explanation: string; specialty: string }
export interface DetectiveItem { id: string; clues: string[]; answer: string; aliases: string[]; explanation: string; specialty: string }

export interface MiniGameContent {
  stitch: StitchItem[];
  odds: OddsItem[];
  triads: TriadItem[];
  connections: ConnectionItem[];
  detective: DetectiveItem[];
}

const modules = import.meta.glob('./minigames/*.json', { eager: true, import: 'default' }) as Record<string, Partial<MiniGameContent>>;

function load(): MiniGameContent {
  const out: MiniGameContent = { stitch: [], odds: [], triads: [], connections: [], detective: [] };
  for (const m of Object.values(modules)) {
    for (const k of Object.keys(out) as (keyof MiniGameContent)[]) {
      const arr = (m as any)?.[k];
      if (Array.isArray(arr)) (out[k] as any[]).push(...arr);
    }
  }
  return out;
}

export const MINIGAMES = load();
