import { describe, it, expect, beforeEach } from 'vitest';
import { resetGlobalRNG } from '../runtime/SeededRNG.js';
import { resetEntityIdCounter, nextEntityId } from '../runtime/IdGenerator.js';
import { CommandType } from '../runtime/CommandQueue.js';
import { HeadlessSimWithTransport } from './helpers/HeadlessSimWithTransport.js';

beforeEach(() => {
    resetGlobalRNG(0);
    resetEntityIdCounter();
});

describe('R010: Full Determinism Verification', () => {
    it('Transport → CommandQueue pipeline works', () => {
        resetGlobalRNG(42);
        resetEntityIdCounter();

        const sim = new HeadlessSimWithTransport(42);
        sim.commandQueue.enqueue({ type: 'SPAWN', x: 0, y: 10, z: 0 }, 1);

        expect(sim.commandQueue.pendingCount).toBe(1);

        sim.runTicks(5);

        expect(sim.units.length).toBe(1);
    });

    it('dual-run produces identical FINAL hash', () => {
        const SEED = 12345;
        const TICKS = 100;

        // 8 commands consume IDs 1-8 via CommandQueue.enqueue()
        // SPAWNs at tick 1 produce units with IDs 9 and 10
        const UNIT_A = 9, UNIT_B = 10;
        const commandScript = [
            { tick: 1, cmd: { type: 'SPAWN', x: 0, y: 10, z: 0 } },
            { tick: 1, cmd: { type: 'SPAWN', x: 5, y: 10, z: 5 } },
            { tick: 5, cmd: { type: 'MOVE_DIR', unitId: UNIT_A, dx: 1, dy: 0, dz: 0 } },
            { tick: 5, cmd: { type: 'MOVE_DIR', unitId: UNIT_B, dx: 0, dy: 0, dz: 1 } },
            { tick: 30, cmd: { type: 'MOVE_DIR', unitId: UNIT_A, dx: 0, dy: 0, dz: -1 } },
            { tick: 50, cmd: { type: 'STOP', unitId: UNIT_B } },
            { tick: 70, cmd: { type: 'MOVE_DIR', unitId: UNIT_B, dx: -1, dy: 0, dz: 0 } },
            { tick: 90, cmd: { type: 'STOP', unitId: UNIT_A } }
        ];

        resetGlobalRNG(SEED);
        resetEntityIdCounter();
        const sim1 = new HeadlessSimWithTransport(SEED);
        for (const { tick, cmd } of commandScript) sim1.commandQueue.enqueue(cmd, tick);
        sim1.runTicks(TICKS);
        const hash1 = sim1.getFinalHash();

        resetGlobalRNG(SEED);
        resetEntityIdCounter();
        const sim2 = new HeadlessSimWithTransport(SEED);
        for (const { tick, cmd } of commandScript) sim2.commandQueue.enqueue(cmd, tick);
        sim2.runTicks(TICKS);
        const hash2 = sim2.getFinalHash();

        expect(hash1).toBe(hash2);
    });

    it('100% PER-TICK hash match (DoD requirement)', () => {
        const SEED = 42;
        const TICKS = 50;

        // 7 commands consume IDs 1-7; SPAWNs produce units 8 and 9
        const UNIT_A = 8, UNIT_B = 9;
        const commandScript = [
            { tick: 1, cmd: { type: 'SPAWN', x: 0, y: 10, z: 0 } },
            { tick: 1, cmd: { type: 'SPAWN', x: 10, y: 10, z: 10 } },
            { tick: 3, cmd: { type: 'MOVE_DIR', unitId: UNIT_A, dx: 1, dy: 0, dz: 1 } },
            { tick: 10, cmd: { type: 'MOVE_DIR', unitId: UNIT_B, dx: -1, dy: 0, dz: 0 } },
            { tick: 25, cmd: { type: 'STOP', unitId: UNIT_A } },
            { tick: 30, cmd: { type: 'MOVE_DIR', unitId: UNIT_A, dx: 0, dy: 0, dz: -1 } },
            { tick: 40, cmd: { type: 'STOP', unitId: UNIT_B } }
        ];

        resetGlobalRNG(SEED);
        resetEntityIdCounter();
        const sim1 = new HeadlessSimWithTransport(SEED);
        for (const { tick, cmd } of commandScript) sim1.commandQueue.enqueue(cmd, tick);
        sim1.runTicks(TICKS);

        resetGlobalRNG(SEED);
        resetEntityIdCounter();
        const sim2 = new HeadlessSimWithTransport(SEED);
        for (const { tick, cmd } of commandScript) sim2.commandQueue.enqueue(cmd, tick);
        sim2.runTicks(TICKS);

        expect(sim1.tickHashes.length).toBe(sim2.tickHashes.length);

        for (let i = 0; i < sim1.tickHashes.length; i++) {
            expect(sim1.tickHashes[i].hash).toBe(sim2.tickHashes[i].hash);
        }
    });

    it('InputFactory → Transport → Queue → Sim flow', () => {
        const SEED = 999;

        resetGlobalRNG(SEED);
        resetEntityIdCounter();
        const sim = new HeadlessSimWithTransport(SEED);

        const EXPECTED_UNIT_ID = 4;

        const commandScript = [
            { tick: 1, cmd: { type: 'SPAWN', x: 0, y: 10, z: 0 } },
            { tick: 5, cmd: { type: CommandType.SELECT, unitId: EXPECTED_UNIT_ID } },
            { tick: 10, cmd: { type: CommandType.MOVE, unitId: EXPECTED_UNIT_ID, position: { x: 100, y: 10, z: 100 } } }
        ];

        for (const { tick, cmd } of commandScript) sim.commandQueue.enqueue(cmd, tick);

        sim.runTicks(15);

        expect(sim.units.length).toBe(1);
        expect(sim.units[0].id).toBe(EXPECTED_UNIT_ID);
        expect(sim.selectedUnit?.id).toBe(EXPECTED_UNIT_ID);

        const u = sim.units[0];
        const moving = u.velocity.x !== 0 || u.velocity.z !== 0;
        expect(moving).toBe(true);
    });

    it('stress test: 10 seeds x 100 ticks each', () => {
        const TICKS = 100;
        const SEEDS = [1, 42, 100, 256, 512, 1000, 2048, 4096, 8192, 9999];

        for (const seed of SEEDS) {
            // 5 commands consume IDs 1-5; SPAWNs produce units 6 and 7
            const UNIT_A = 6, UNIT_B = 7;
            const commandScript = [
                { tick: 1, cmd: { type: 'SPAWN', x: 0, y: 10, z: 0 } },
                { tick: 1, cmd: { type: 'SPAWN', x: seed % 20, y: 10, z: seed % 30 } },
                { tick: 5, cmd: { type: 'MOVE_DIR', unitId: UNIT_A, dx: 1, dy: 0, dz: 0 } },
                { tick: 10, cmd: { type: 'MOVE_DIR', unitId: UNIT_B, dx: 0, dy: 0, dz: 1 } },
                { tick: 50, cmd: { type: 'STOP', unitId: UNIT_A } }
            ];

            resetGlobalRNG(seed);
            resetEntityIdCounter();
            const sim1 = new HeadlessSimWithTransport(seed);
            for (const { tick, cmd } of commandScript) sim1.commandQueue.enqueue(cmd, tick);
            sim1.runTicks(TICKS);

            resetGlobalRNG(seed);
            resetEntityIdCounter();
            const sim2 = new HeadlessSimWithTransport(seed);
            for (const { tick, cmd } of commandScript) sim2.commandQueue.enqueue(cmd, tick);
            sim2.runTicks(TICKS);

            for (let i = 0; i < sim1.tickHashes.length; i++) {
                expect(sim1.tickHashes[i].hash).toBe(sim2.tickHashes[i].hash);
            }
        }
    });
});
