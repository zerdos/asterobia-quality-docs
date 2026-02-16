import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { getSimState } from '../tools/get-sim-state.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('getSimState', () => {
  it('returns initial state', () => {
    const sim = new HeadlessSim(42);
    const result = getSimState(sim);
    expect(result.tickCount).toBe(0);
    expect(result.unitCount).toBe(0);
    expect(result.selectedUnitId).toBeNull();
    expect(result.rngState).toBeDefined();
    expect(result.entityIdCounter).toBeDefined();
    expect(typeof result.hash).toBe('string');
  });

  it('reflects state after ticks', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(5);
    const result = getSimState(sim);
    expect(result.tickCount).toBe(5);
    expect(result.unitCount).toBe(1);
  });

  it('reflects selected unit', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const unitId = sim.units[0].id;
    sim.commandQueue.enqueue({ type: 'SELECT', unitId }, null);
    sim.runTicks(1);
    const result = getSimState(sim);
    expect(result.selectedUnitId).toBe(unitId);
  });
});
