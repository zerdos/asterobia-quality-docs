import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { saveState } from '../tools/save-state.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('saveState', () => {
  it('saves current state', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(5);
    const result = saveState(sim, 'slot1');
    expect(result.success).toBe(true);
    expect(result.slotName).toBe('slot1');
    expect(result.tickCount).toBe(5);
    expect(typeof result.hash).toBe('string');
  });

  it('fails with empty slot name', () => {
    const sim = new HeadlessSim(42);
    const result = saveState(sim, '');
    expect(result.success).toBe(false);
  });

  it('overwrites existing slot', () => {
    const sim = new HeadlessSim(42);
    sim.runTicks(3);
    saveState(sim, 'slot1');
    sim.runTicks(5);
    const result = saveState(sim, 'slot1');
    expect(result.success).toBe(true);
    expect(result.tickCount).toBe(8);
  });

  it('multiple slots independent', () => {
    const sim = new HeadlessSim(42);
    sim.runTicks(3);
    saveState(sim, 'a');
    sim.runTicks(5);
    saveState(sim, 'b');
    expect(sim.getSaveSlots()).toContain('a');
    expect(sim.getSaveSlots()).toContain('b');
  });
});
