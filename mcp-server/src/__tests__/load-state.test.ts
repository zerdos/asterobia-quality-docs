import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { saveState } from '../tools/save-state.js';
import { loadState } from '../tools/load-state.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('loadState', () => {
  it('fails for nonexistent slot', () => {
    const sim = new HeadlessSim(42);
    const result = loadState(sim, 'nonexistent');
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('fails with empty slot name', () => {
    const sim = new HeadlessSim(42);
    const result = loadState(sim, '');
    expect(result.success).toBe(false);
  });

  it('restores saved state', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(5);
    const hashBefore = sim.getHash();
    saveState(sim, 'checkpoint');

    sim.runTicks(10);
    expect(sim.simLoop.tickCount).toBe(15);

    const result = loadState(sim, 'checkpoint');
    expect(result.success).toBe(true);
    expect(result.tickCount).toBe(5);
    expect(result.unitCount).toBe(1);
    expect(sim.getHash()).toBe(hashBefore);
  });

  it('loaded state continues deterministically', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.commandQueue.enqueue({ type: 'MOVE_DIR', unitId: 1, dx: 1, dy: 0, dz: 0 }, 3);
    sim.runTicks(10);
    saveState(sim, 'checkpoint');
    sim.runTicks(20);
    const hashAfterContinue = sim.getHash();

    // Reload and continue
    loadState(sim, 'checkpoint');
    sim.runTicks(20);
    expect(sim.getHash()).toBe(hashAfterContinue);
  });
});
