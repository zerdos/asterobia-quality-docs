import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim } from '../sim/headless-sim.js';
import { getCommandQueue } from '../tools/get-command-queue.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('getCommandQueue', () => {
  it('returns empty queue initially', () => {
    const sim = new HeadlessSim(42);
    const result = getCommandQueue(sim);
    expect(result.pendingCount).toBe(0);
    expect(result.historyCount).toBe(0);
    expect(result.pending).toEqual([]);
    expect(result.recentHistory).toEqual([]);
  });

  it('shows pending commands', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 10);
    const result = getCommandQueue(sim);
    expect(result.pendingCount).toBe(1);
    expect(result.pending.length).toBe(1);
  });

  it('shows history after flush', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const result = getCommandQueue(sim);
    expect(result.historyCount).toBeGreaterThan(0);
    expect(result.recentHistory.length).toBeGreaterThan(0);
  });
});
