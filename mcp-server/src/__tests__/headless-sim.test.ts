import { describe, it, expect, beforeEach } from 'vitest';
import { HeadlessSim, CommandType } from '../sim/headless-sim.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('HeadlessSim', () => {
  it('initializes with seed', () => {
    const sim = new HeadlessSim(42);
    expect(sim.seed).toBe(42);
    expect(sim.units.length).toBe(0);
    expect(sim.selectedUnit).toBeNull();
    expect(sim.simLoop.tickCount).toBe(0);
  });

  it('runs ticks', () => {
    const sim = new HeadlessSim(42);
    sim.runTicks(10);
    expect(sim.simLoop.tickCount).toBe(10);
    expect(sim.tickHashes.length).toBe(10);
  });

  it('executes SPAWN command', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 5, y: 10, z: 5 }, 1);
    sim.runTicks(2);
    expect(sim.units.length).toBe(1);
    expect(sim.units[0].position.x).toBeCloseTo(5, 0);
    expect(sim.units[0].position.y).toBeCloseTo(10, 0);
  });

  it('executes SELECT command', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const unitId = sim.units[0].id;
    sim.commandQueue.enqueue({ type: CommandType.SELECT, unitId }, null);
    sim.runTicks(1);
    expect(sim.selectedUnit?.id).toBe(unitId);
  });

  it('executes DESELECT command', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const unitId = sim.units[0].id;
    sim.commandQueue.enqueue({ type: CommandType.SELECT, unitId }, null);
    sim.runTicks(1);
    expect(sim.selectedUnit).not.toBeNull();
    sim.commandQueue.enqueue({ type: CommandType.DESELECT }, null);
    sim.runTicks(1);
    expect(sim.selectedUnit).toBeNull();
  });

  it('executes MOVE command', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const unitId = sim.units[0].id;
    sim.commandQueue.enqueue({
      type: CommandType.MOVE,
      unitId,
      position: { x: 100, y: 10, z: 100 },
    }, null);
    sim.runTicks(5);
    const u = sim.units[0];
    expect(u.velocity.x !== 0 || u.velocity.z !== 0).toBe(true);
  });

  it('executes MOVE_DIR command', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const unitId = sim.units[0].id;
    sim.commandQueue.enqueue({ type: 'MOVE_DIR', unitId, dx: 1, dy: 0, dz: 0 }, null);
    sim.runTicks(5);
    expect(sim.units[0].velocity.x).toBeCloseTo(1);
  });

  it('executes STOP command', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    const unitId = sim.units[0].id;
    sim.commandQueue.enqueue({ type: 'MOVE_DIR', unitId, dx: 1, dy: 0, dz: 0 }, null);
    sim.runTicks(2);
    sim.commandQueue.enqueue({ type: 'STOP', unitId }, null);
    sim.runTicks(1);
    expect(sim.units[0].velocity.x).toBe(0);
  });

  it('serializeState returns correct structure', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(3);
    const state = sim.getStateSnapshot();
    expect(state.tickCount).toBe(3);
    expect(state.units.length).toBe(1);
    expect(state.units[0].position).toBeDefined();
    expect(state.selectedUnitId).toBeNull();
  });

  it('getHash returns consistent hash', () => {
    const sim = new HeadlessSim(42);
    const hash1 = sim.getHash();
    const hash2 = sim.getHash();
    expect(hash1).toBe(hash2);
  });

  it('reset restores initial state', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(10);
    expect(sim.units.length).toBe(1);
    sim.reset();
    expect(sim.units.length).toBe(0);
    expect(sim.simLoop.tickCount).toBe(0);
    expect(sim.tickHashes.length).toBe(0);
  });

  it('sendCommand goes through transport', () => {
    const sim = new HeadlessSim(42);
    sim.sendCommand({ type: 'SPAWN', x: 0, y: 10, z: 0 });
    sim.runTicks(2);
    expect(sim.units.length).toBe(1);
  });

  it('getRngState returns current RNG state', () => {
    const sim = new HeadlessSim(42);
    const state = sim.getRngState();
    expect(state).toHaveProperty('seed');
    expect(state).toHaveProperty('state');
    expect(state).toHaveProperty('callCount');
  });

  it('getEntityIdCounter returns current counter', () => {
    const sim = new HeadlessSim(42);
    sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);
    sim.runTicks(2);
    expect(sim.getEntityIdCounter()).toBeGreaterThan(0);
  });
});
