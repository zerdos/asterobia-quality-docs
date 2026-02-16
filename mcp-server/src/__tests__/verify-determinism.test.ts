import { describe, it, expect, beforeEach } from 'vitest';
import { verifyDeterminism } from '../tools/verify-determinism.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('verifyDeterminism', () => {
  it('empty sim is deterministic', () => {
    const result = verifyDeterminism(42, 50, []);
    expect(result.deterministic).toBe(true);
    expect(result.hash1).toBe(result.hash2);
    expect(result.firstMismatchTick).toBeNull();
  });

  it('sim with commands is deterministic', () => {
    const result = verifyDeterminism(42, 50, [
      { tick: 1, command: { type: 'SPAWN', x: 0, y: 10, z: 0 } },
      { tick: 1, command: { type: 'SPAWN', x: 5, y: 10, z: 5 } },
      { tick: 5, command: { type: 'MOVE_DIR', unitId: 1, dx: 1, dy: 0, dz: 0 } },
      { tick: 10, command: { type: 'STOP', unitId: 1 } },
    ]);
    expect(result.deterministic).toBe(true);
    expect(result.hash1).toBe(result.hash2);
  });

  it('returns correct metadata', () => {
    const result = verifyDeterminism(123, 20, []);
    expect(result.seed).toBe(123);
    expect(result.ticks).toBe(20);
  });

  it('reports correct hash strings', () => {
    const result = verifyDeterminism(42, 10, [
      { tick: 1, command: { type: 'SPAWN', x: 0, y: 10, z: 0 } },
    ]);
    expect(typeof result.hash1).toBe('string');
    expect(result.hash1.length).toBeGreaterThan(0);
  });
});
