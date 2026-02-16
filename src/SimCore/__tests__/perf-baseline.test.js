import { describe, it, expect, beforeEach } from 'vitest';
import { createRNG } from '../runtime/SeededRNG.js';
import { nextEntityId, resetEntityIdCounter } from '../runtime/IdGenerator.js';
import { CommandQueue } from '../runtime/CommandQueue.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('Performance Baselines', () => {
    it('RNG generates 100k values in < 50ms', () => {
        const rng = createRNG(42);
        const start = performance.now();
        for (let i = 0; i < 100_000; i++) {
            rng.next();
        }
        const elapsed = performance.now() - start;
        expect(elapsed).toBeLessThan(50);
    });

    it('Entity ID generation: 10k IDs in < 10ms', () => {
        resetEntityIdCounter();
        const start = performance.now();
        for (let i = 0; i < 10_000; i++) {
            nextEntityId();
        }
        const elapsed = performance.now() - start;
        expect(elapsed).toBeLessThan(10);
    });

    it('CommandQueue: 1k enqueue+flush in < 50ms', () => {
        resetEntityIdCounter();
        const queue = new CommandQueue();
        const start = performance.now();
        for (let i = 0; i < 1_000; i++) {
            queue.enqueue({ type: 'MOVE', x: i });
        }
        queue.flush(1);
        const elapsed = performance.now() - start;
        expect(elapsed).toBeLessThan(50);
    });
});
