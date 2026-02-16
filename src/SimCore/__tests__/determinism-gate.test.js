import { describe, it, expect, beforeEach } from 'vitest';
import { SeededRNG, createRNG } from '../runtime/SeededRNG.js';
import { nextEntityId, resetEntityIdCounter } from '../runtime/IdGenerator.js';
import { CommandQueue } from '../runtime/CommandQueue.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('Determinism Gate', () => {
    describe('SeededRNG reproducibility', () => {
        it('same seed produces identical sequence (1000 values)', () => {
            const rng1 = createRNG(12345);
            const rng2 = createRNG(12345);
            const seq1 = Array.from({ length: 1000 }, () => rng1.next());
            const seq2 = Array.from({ length: 1000 }, () => rng2.next());
            expect(seq1).toEqual(seq2);
        });

        it('different seeds produce different sequences', () => {
            const rng1 = createRNG(12345);
            const rng2 = createRNG(54321);
            const val1 = rng1.next();
            const val2 = rng2.next();
            expect(val1).not.toBe(val2);
        });

        it('state save/restore produces identical continuation', () => {
            const rng1 = createRNG(42);
            // Advance some steps
            for (let i = 0; i < 100; i++) rng1.next();
            const state = rng1.getState();
            const afterSave = Array.from({ length: 50 }, () => rng1.next());

            const rng2 = createRNG(0);
            rng2.setState(state);
            const afterRestore = Array.from({ length: 50 }, () => rng2.next());

            expect(afterSave).toEqual(afterRestore);
        });
    });

    describe('IdGenerator determinism', () => {
        it('reset + generate produces same IDs', () => {
            resetEntityIdCounter();
            const ids1 = Array.from({ length: 100 }, () => nextEntityId());
            resetEntityIdCounter();
            const ids2 = Array.from({ length: 100 }, () => nextEntityId());
            expect(ids1).toEqual(ids2);
        });

        it('IDs are sequential integers', () => {
            resetEntityIdCounter();
            const ids = Array.from({ length: 50 }, () => nextEntityId());
            for (let i = 0; i < ids.length; i++) {
                expect(ids[i]).toBe(i + 1);
            }
        });
    });

    describe('Command ordering', () => {
        it('commands flushed in FIFO sequence order', () => {
            resetEntityIdCounter();
            const queue = new CommandQueue();
            queue.enqueue({ type: 'A', payload: 1 });
            queue.enqueue({ type: 'B', payload: 2 });
            queue.enqueue({ type: 'C', payload: 3 });

            const flushed = queue.flush(1);
            expect(flushed.map(c => c.type)).toEqual(['A', 'B', 'C']);
            expect(flushed.map(c => c.seq)).toEqual([0, 1, 2]);
        });

        it('two queues with same commands produce same flush order', () => {
            resetEntityIdCounter();
            const q1 = new CommandQueue();
            q1.enqueue({ type: 'MOVE', x: 10 });
            q1.enqueue({ type: 'SELECT', id: 5 });
            q1.enqueue({ type: 'MOVE', x: 20 });
            const flush1 = q1.flush(1);

            resetEntityIdCounter();
            const q2 = new CommandQueue();
            q2.enqueue({ type: 'MOVE', x: 10 });
            q2.enqueue({ type: 'SELECT', id: 5 });
            q2.enqueue({ type: 'MOVE', x: 20 });
            const flush2 = q2.flush(1);

            expect(flush1.map(c => c.type)).toEqual(flush2.map(c => c.type));
            expect(flush1.map(c => c.seq)).toEqual(flush2.map(c => c.seq));
        });
    });

    describe('1000-tick simulation replay', () => {
        it('two identical replays produce same final RNG state', () => {
            function runSimulation(seed) {
                const rng = createRNG(seed);
                let accumulator = 0;
                for (let tick = 0; tick < 1000; tick++) {
                    const val = rng.next();
                    accumulator = (accumulator + val) | 0;
                    if (val > 0.5) {
                        rng.next(); // Extra call for "combat"
                    }
                }
                return { accumulator, finalValue: rng.next(), callCount: rng.callCount };
            }

            const run1 = runSimulation(42);
            const run2 = runSimulation(42);
            expect(run1.accumulator).toBe(run2.accumulator);
            expect(run1.finalValue).toBe(run2.finalValue);
            expect(run1.callCount).toBe(run2.callCount);
        });

        it('different seeds produce different simulation results', () => {
            function runSimulation(seed) {
                const rng = createRNG(seed);
                let accumulator = 0;
                for (let tick = 0; tick < 1000; tick++) {
                    accumulator += rng.next();
                }
                return accumulator;
            }

            const result1 = runSimulation(42);
            const result2 = runSimulation(99);
            expect(result1).not.toBe(result2);
        });
    });

    describe('Combined determinism (RNG + IDs + Commands)', () => {
        it('full replay with all systems produces identical output', () => {
            function fullReplay(seed) {
                resetEntityIdCounter();
                const rng = createRNG(seed);
                const queue = new CommandQueue();
                const results = [];

                for (let tick = 0; tick < 100; tick++) {
                    // Simulate spawning based on RNG
                    if (rng.next() > 0.8) {
                        const id = nextEntityId();
                        queue.enqueue({ type: 'SPAWN', unitId: id });
                    }
                    // Simulate movement commands
                    if (rng.next() > 0.5) {
                        queue.enqueue({ type: 'MOVE', x: rng.next() });
                    }
                    // Flush and record
                    const cmds = queue.flush(tick);
                    results.push({
                        tick,
                        commandCount: cmds.length,
                        rngValue: rng.next()
                    });
                }

                return results;
            }

            const replay1 = fullReplay(12345);
            const replay2 = fullReplay(12345);
            expect(replay1).toEqual(replay2);
        });
    });
});
