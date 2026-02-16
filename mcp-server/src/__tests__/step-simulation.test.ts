import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { stepSimulation } from '../tools/step-simulation.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('stepSimulation', () => {
  it('advances by N ticks', () => {
    const sim = new HeadlessSim(42);
    const result = stepSimulation(sim, 10);
    expect(result.ticksBefore).toBe(0);
    expect(result.ticksAfter).toBe(10);
    expect(result.ticksAdvanced).toBe(10);
  });

  it('handles zero ticks', () => {
    const sim = new HeadlessSim(42);
    const result = stepSimulation(sim, 0);
    expect(result.ticksAdvanced).toBe(0);
  });

  it('handles negative ticks', () => {
    const sim = new HeadlessSim(42);
    const result = stepSimulation(sim, -5);
    expect(result.ticksAdvanced).toBe(0);
  });

  it('handles fractional ticks', () => {
    const sim = new HeadlessSim(42);
    const result = stepSimulation(sim, 5.7);
    expect(result.ticksAdvanced).toBe(5);
    expect(result.ticksAfter).toBe(5);
  });

  it('returns hash and unit count', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    const result = stepSimulation(sim, 5);
    expect(result.unitCount).toBe(1);
    expect(typeof result.hash).toBe('string');
  });

  it('advances from current tick', () => {
    const sim = new HeadlessSim(42);
    sim.runTicks(5);
    const result = stepSimulation(sim, 3);
    expect(result.ticksBefore).toBe(5);
    expect(result.ticksAfter).toBe(8);
  });
});
