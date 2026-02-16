import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { injectCommand } from '../tools/inject-command.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('injectCommand', () => {
  it('enqueues a command', () => {
    const sim = new HeadlessSim(42);
    const result = injectCommand(sim, { type: 'SPAWN', x: 0, y: 10, z: 0 });
    expect(result.success).toBe(true);
    expect(result.pendingCount).toBe(1);
  });

  it('rejects command without type', () => {
    const sim = new HeadlessSim(42);
    const result = injectCommand(sim, { type: '' });
    expect(result.success).toBe(false);
  });

  it('accepts scheduled tick', () => {
    const sim = new HeadlessSim(42);
    const result = injectCommand(sim, { type: 'SPAWN', x: 0, y: 10, z: 0 }, 5);
    expect(result.success).toBe(true);
    sim.runTicks(3);
    expect(sim.units.length).toBe(0);
    sim.runTicks(3);
    expect(sim.units.length).toBe(1);
  });

  it('command executes after step', () => {
    const sim = new HeadlessSim(42);
    injectCommand(sim, { type: 'SPAWN', x: 0, y: 10, z: 0 });
    sim.runTicks(1);
    expect(sim.units.length).toBe(1);
  });
});
