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
      allocations: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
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
      allocations: { MOVE_ROLL: 0.3, OPTICAL_VISION: 0.3 },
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
      allocations: { MOVE_ROLL: 0.10, OPTICAL_VISION: 0.90 },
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
      allocations: { fakePower: 0.5, OPTICAL_VISION: 0.5 },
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
      allocations: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('divisible'))).toBe(true);
  });

  it('warns when sub-allocations are missing for WPN_SHOOT', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Gunner',
      designPct: 100,
      allocations: { WPN_SHOOT: 0.5, SHIELD_PASSIVE: 0.5 },
    });
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.includes('sub-allocations'))).toBe(true);
  });

  it('validates sub-allocations for WPN_SHOOT', () => {
    const result = validateBlueprint({
      id: 'bp-1',
      ownerId: 'player-1',
      name: 'Gunner',
      designPct: 100,
      allocations: { WPN_SHOOT: 0.5, SHIELD_PASSIVE: 0.5 },
      subAllocations: { WPN_SHOOT: { power: 0.25, rate: 0.25, range: 0.25, accuracy: 0.25 } },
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
