import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { hashSimState } from '../tools/hash-state.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('hashSimState', () => {
  it('returns hash for empty sim', () => {
    const sim = new HeadlessSim(42);
    const result = hashSimState(sim);
    expect(typeof result.hash).toBe('string');
    expect(result.tickCount).toBe(0);
    expect(result.unitCount).toBe(0);
  });

  it('hash changes after ticks with units', () => {
    const sim = new HeadlessSim(42);
    const hash1 = hashSimState(sim).hash;
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.commandQueue.enqueue({ type: 'MOVE_DIR', unitId: 1, dx: 1, dy: 0, dz: 0 }, 2);
    sim.runTicks(5);
    const hash2 = hashSimState(sim).hash;
    expect(hash1).not.toBe(hash2);
  });

  it('consistent hash for same state', () => {
    const sim = new HeadlessSim(42);
    sim.runTicks(5);
    const h1 = hashSimState(sim).hash;
    const h2 = hashSimState(sim).hash;
    expect(h1).toBe(h2);
  });

  it('returns correct counts', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 5, y: 10, z: 5 }, 1);
    sim.runTicks(3);
    const result = hashSimState(sim);
    expect(result.tickCount).toBe(3);
    expect(result.unitCount).toBe(2);
  });
});
