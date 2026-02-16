import { describe, it, expect, beforeEach } from 'vitest';
import { validateBlueprint } from '../tools/validate-blueprint.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('validateBlueprint', () => {
  it('validates a correct blueprint', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Scout',
      designPct: 60,
      allocations: { move: 0.5, vision: 0.5 },
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects allocations that do not sum to 100%', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Bad',
      designPct: 100,
      allocations: { move: 0.3, vision: 0.3 },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('100%'))).toBe(true);
  });

  it('rejects allocation below minimum', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Bad',
      designPct: 100,
      allocations: { move: 0.10, vision: 0.90 },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('below minimum'))).toBe(true);
  });

  it('rejects unknown features', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Bad',
      designPct: 100,
      allocations: { fakePower: 0.5, vision: 0.5 },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('Unknown feature'))).toBe(true);
  });

  it('rejects invalid designPct', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Bad',
      designPct: 35,
      allocations: { move: 0.5, vision: 0.5 },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('divisible'))).toBe(true);
  });

  it('warns when sub-allocations are missing for shot', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Gunner',
      designPct: 100,
      allocations: { shot: 0.5, shield: 0.5 },
    });
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.includes('sub-allocations'))).toBe(true);
  });

  it('validates sub-allocations for shot', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Gunner',
      designPct: 100,
      allocations: { shot: 0.5, shield: 0.5 },
      subAllocations: { shot: { range: 0.33, power: 0.33, rate: 0.34 } },
    });
    expect(result.valid).toBe(true);
    expect(result.warnings).toHaveLength(0);
  });

  it('rejects null blueprint', () => {
    const result = validateBlueprint(null as any);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
