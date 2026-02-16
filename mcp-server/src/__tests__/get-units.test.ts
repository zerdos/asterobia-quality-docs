import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { getUnits } from '../tools/get-units.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('getUnits', () => {
  it('returns empty array initially', () => {
    const sim = new HeadlessSim(42);
    expect(getUnits(sim)).toEqual([]);
  });

  it('returns spawned units', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 5, y: 10, z: 5 }, 1);
    sim.runTicks(2);
    const units = getUnits(sim);
    expect(units.length).toBe(2);
    expect(units[0]).toHaveProperty('id');
    expect(units[0]).toHaveProperty('position');
    expect(units[0]).toHaveProperty('health');
  });

  it('returns serialized copies (not references)', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const units = getUnits(sim);
    units[0].position.x = 9999;
    expect(sim.units[0].position.x).not.toBe(9999);
  });
});
