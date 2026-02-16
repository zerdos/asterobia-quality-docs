import { describe, it, expect, beforeEach } from 'vitest';
import {
    nextEntityId,
    peekEntityId,
    resetEntityIdCounter,
    setEntityIdCounter
} from '../IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('IdGenerator', () => {
    it('IDs are sequential integers starting from 1', () => {
        const id1 = nextEntityId();
        const id2 = nextEntityId();
        const id3 = nextEntityId();

        expect(id1).toBe(1);
        expect(id2).toBe(2);
        expect(id3).toBe(3);
        expect(Number.isInteger(id1)).toBe(true);
        expect(Number.isInteger(id2)).toBe(true);
        expect(Number.isInteger(id3)).toBe(true);
    });

    it('reset counter returns to 0', () => {
        nextEntityId();
        nextEntityId();

        resetEntityIdCounter();
        const afterReset = nextEntityId();

        expect(afterReset).toBe(1);
    });

    it('peek does not increment counter', () => {
        nextEntityId(); // 1
        nextEntityId(); // 2

        const peek1 = peekEntityId();
        const peek2 = peekEntityId();
        const next = nextEntityId(); // 3

        expect(peek1).toBe(2);
        expect(peek2).toBe(2);
        expect(next).toBe(3);
    });

    it('set counter to specific value', () => {
        setEntityIdCounter(100);

        const id = nextEntityId();
        expect(id).toBe(101);
    });

    it('deterministic replay (same sequence after reset)', () => {
        const run1 = [nextEntityId(), nextEntityId(), nextEntityId()];

        resetEntityIdCounter();
        const run2 = [nextEntityId(), nextEntityId(), nextEntityId()];

        expect(run1).toEqual(run2);
    });
});
