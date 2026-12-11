/** Bundles every vet case file in ./vet (drop in a new JSON array to add more). */
import { validateVetCases, type VetCase } from '../engine/vet.ts';

const modules = import.meta.glob('./vet/*.json', { eager: true, import: 'default' }) as Record<string, unknown[]>;
const raw = Object.keys(modules).sort().flatMap((k) => (Array.isArray(modules[k]) ? modules[k] : []));
export const VET_CASES: VetCase[] = validateVetCases(raw).valid;
