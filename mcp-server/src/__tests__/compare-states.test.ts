import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { compareStates } from '../tools/compare-states.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('compareStates', () => {
  it('detects identical states (slot vs current)', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(5);
    sim.saveState('snap1');
    // Current state matches snap1 since nothing changed
    const result = compareStates(sim, 'snap1');
    expect(result.equal).toBe(true);
    expect(result.diffs).toHaveLength(0);
    expect(result.slotA).toBe('snap1');
    expect(result.slotB).toBe('current');
  });

  it('detects differences after advancing ticks', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(5);
    sim.saveState('before');
    sim.runTicks(10);
    const result = compareStates(sim, 'before');
    expect(result.equal).toBe(false);
    expect(result.diffs.length).toBeGreaterThan(0);
  });

  it('compares two saved slots', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(5);
    sim.saveState('slot1');
    sim.runTicks(10);
    sim.saveState('slot2');
    const result = compareStates(sim, 'slot1', 'slot2');
    expect(result.equal).toBe(false);
    expect(result.slotA).toBe('slot1');
    expect(result.slotB).toBe('slot2');
  });

  it('returns error for missing slotA', () => {
    const sim = new HeadlessSim(42);
    const result = compareStates(sim, 'nonexistent');
    expect(result.error).toContain('not found');
  });

  it('returns error for missing slotB', () => {
    const sim = new HeadlessSim(42);
    sim.runTicks(3);
    sim.saveState('exists');
    const result = compareStates(sim, 'exists', 'ghost');
    expect(result.error).toContain('not found');
  });

  it('returns error for empty slotA', () => {
    const sim = new HeadlessSim(42);
    const result = compareStates(sim, '');
    expect(result.error).toBe('slotA is required');
  });

  it('uses positionEpsilon for fuzzy comparison', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    // Issue a MOVE so the unit changes position over time
    sim.commandQueue.enqueue({ type: 'MOVE', unitId: 1, x: 5, y: 10, z: 5 }, 3);
    sim.runTicks(3);
    sim.saveState('snap_a');
    sim.runTicks(3);
    sim.saveState('snap_b');
    // Exact comparison detects differences
    const exact = compareStates(sim, 'snap_a', 'snap_b');
    expect(exact.equal).toBe(false);
    expect(exact.diffs.length).toBeGreaterThan(0);
    // With large epsilon, position diffs are suppressed (tickCount may remain)
    const fuzzy = compareStates(sim, 'snap_a', 'snap_b', 1000);
    const fuzzyPosDiffs = fuzzy.diffs.filter(d => d.includes('position'));
    expect(fuzzyPosDiffs).toHaveLength(0);
  });

  it('restores sim state after comparison', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(5);
    sim.saveState('snap1');
    sim.runTicks(10);
    const hashBefore = sim.getHash();
    compareStates(sim, 'snap1');
    const hashAfter = sim.getHash();
    expect(hashAfter).toBe(hashBefore);
  });
});
