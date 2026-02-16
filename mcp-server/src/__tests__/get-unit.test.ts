import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { getUnit } from '../tools/get-unit.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('getUnit', () => {
  it('returns not found for missing unit', () => {
    const sim = new HeadlessSim(42);
    const result = getUnit(sim, 999);
    expect(result.found).toBe(false);
    expect(result.unit).toBeNull();
  });

  it('returns unit by ID', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const unitId = sim.units[0].id;
    const result = getUnit(sim, unitId);
    expect(result.found).toBe(true);
    expect(result.unit).not.toBeNull();
    expect(result.unit!.id).toBe(unitId);
  });

  it('returns serialized copy', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const unitId = sim.units[0].id;
    const result = getUnit(sim, unitId);
    result.unit!.position.x = 9999;
    expect(sim.units[0].position.x).not.toBe(9999);
  });
});
