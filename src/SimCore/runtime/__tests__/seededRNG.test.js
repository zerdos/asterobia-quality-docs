import { describe, it, expect, beforeEach } from 'vitest';
import {
    SeededRNG,
    createRNG,
    resetGlobalRNG,
    rngNext,
    globalRNG
} from '../SeededRNG.js';

beforeEach(() => {
    resetGlobalRNG(0);
});

describe('SeededRNG', () => {
    it('same seed produces same sequence', () => {
        const rng1 = createRNG(12345);
        const rng2 = createRNG(12345);

        const seq1 = [rng1.next(), rng1.next(), rng1.next(), rng1.next(), rng1.next()];
        const seq2 = [rng2.next(), rng2.next(), rng2.next(), rng2.next(), rng2.next()];

        for (let i = 0; i < seq1.length; i++) {
            expect(seq1[i]).toBe(seq2[i]);
        }
    });

    it('different seeds produce different sequences', () => {
        const rng1 = createRNG(12345);
        const rng2 = createRNG(54321);

        const seq1 = [rng1.next(), rng1.next(), rng1.next()];
        const seq2 = [rng2.next(), rng2.next(), rng2.next()];

        let allSame = true;
        for (let i = 0; i < seq1.length; i++) {
            if (seq1[i] !== seq2[i]) {
                allSame = false;
                break;
            }
        }
        expect(allSame).toBe(false);
    });

    it('reset returns to same sequence', () => {
        const rng = createRNG(99999);

        const first = [rng.next(), rng.next(), rng.next()];
        rng.reset();
        const second = [rng.next(), rng.next(), rng.next()];

        for (let i = 0; i < first.length; i++) {
            expect(first[i]).toBe(second[i]);
        }
    });

    it('output is in [0, 1) range', () => {
        const rng = createRNG(42);

        for (let i = 0; i < 1000; i++) {
            const val = rng.next();
            expect(val).toBeGreaterThanOrEqual(0);
            expect(val).toBeLessThan(1);
        }
    });

    it('nextInt produces integers in range', () => {
        const rng = createRNG(777);

        for (let i = 0; i < 100; i++) {
            const val = rng.nextInt(10);
            expect(Number.isInteger(val)).toBe(true);
            expect(val).toBeGreaterThanOrEqual(0);
            expect(val).toBeLessThan(10);
        }
    });

    it('global RNG determinism', () => {
        resetGlobalRNG(88888);
        const first = [rngNext(), rngNext(), rngNext()];

        resetGlobalRNG(88888);
        const second = [rngNext(), rngNext(), rngNext()];

        for (let i = 0; i < first.length; i++) {
            expect(first[i]).toBe(second[i]);
        }
    });

    it('state serialization roundtrip', () => {
        const rng = createRNG(11111);
        rng.next();
        rng.next();

        const state = rng.getState();
        const val1 = rng.next();

        const rng2 = createRNG(0);
        rng2.setState(state);
        const val2 = rng2.next();

        expect(val1).toBe(val2);
    });

    it('call count tracking', () => {
        const rng = createRNG(22222);

        expect(rng.callCount).toBe(0);

        rng.next();
        rng.next();
        rng.next();

        expect(rng.callCount).toBe(3);

        rng.reset();

        expect(rng.callCount).toBe(0);
    });
});
