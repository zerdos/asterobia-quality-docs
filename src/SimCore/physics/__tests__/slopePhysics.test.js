import { describe, it, expect } from 'vitest';
import {
    SLOPE_BANDS,
    getSlopeBand,
    getSlopeSpeedMultiplier,
    canTraverse,
    getSlopeEffect
} from '../SlopePhysics.js';

describe('SlopePhysics', () => {
    describe('SLOPE_BANDS constants', () => {
        it('has correct thresholds', () => {
            expect(SLOPE_BANDS.FLAT_MAX).toBe(10);
            expect(SLOPE_BANDS.PENALTY_MAX).toBe(40);
            expect(SLOPE_BANDS.CRITICAL_MAX).toBe(60);
        });

        it('has 4 labels', () => {
            expect(SLOPE_BANDS.labels).toEqual(['FLAT', 'PENALTY', 'CRITICAL', 'BLOCKED']);
        });

        it('is frozen', () => {
            expect(Object.isFrozen(SLOPE_BANDS)).toBe(true);
        });
    });

    describe('getSlopeBand', () => {
        it('returns band 0 at 0 degrees', () => {
            expect(getSlopeBand(0)).toBe(0);
        });

        it('returns band 0 at exactly 10 degrees', () => {
            expect(getSlopeBand(10)).toBe(0);
        });

        it('returns band 1 just above 10 degrees', () => {
            expect(getSlopeBand(10.001)).toBe(1);
        });

        it('returns band 1 at exactly 40 degrees', () => {
            expect(getSlopeBand(40)).toBe(1);
        });

        it('returns band 2 just above 40 degrees', () => {
            expect(getSlopeBand(40.001)).toBe(2);
        });

        it('returns band 2 at exactly 60 degrees', () => {
            expect(getSlopeBand(60)).toBe(2);
        });

        it('returns band 3 just above 60 degrees', () => {
            expect(getSlopeBand(60.001)).toBe(3);
        });

        it('returns band 3 at 90 degrees', () => {
            expect(getSlopeBand(90)).toBe(3);
        });

        it('treats negative angles as absolute value', () => {
            expect(getSlopeBand(-5)).toBe(0);
            expect(getSlopeBand(-25)).toBe(1);
            expect(getSlopeBand(-50)).toBe(2);
            expect(getSlopeBand(-70)).toBe(3);
        });
    });

    describe('getSlopeSpeedMultiplier', () => {
        it('returns 1.0 at 0 degrees', () => {
            expect(getSlopeSpeedMultiplier(0)).toBe(1.0);
        });

        it('returns 1.0 at 10 degrees (FLAT boundary)', () => {
            expect(getSlopeSpeedMultiplier(10)).toBe(1.0);
        });

        it('returns 1.0 at start of PENALTY band', () => {
            // Just barely into band 1, still very close to 1.0
            const mult = getSlopeSpeedMultiplier(10.001);
            expect(mult).toBeCloseTo(1.0, 2);
        });

        it('returns ~0.65 at 25 degrees (midpoint of PENALTY)', () => {
            // t = (25-10)/30 = 0.5, lerp(1.0, 0.3, 0.5) = 0.65
            expect(getSlopeSpeedMultiplier(25)).toBeCloseTo(0.65, 4);
        });

        it('returns 0.3 at 40 degrees (end of PENALTY)', () => {
            expect(getSlopeSpeedMultiplier(40)).toBeCloseTo(0.3, 4);
        });

        it('returns ~0.175 at 50 degrees (midpoint of CRITICAL)', () => {
            // t = (50-40)/20 = 0.5, lerp(0.3, 0.05, 0.5) = 0.175
            expect(getSlopeSpeedMultiplier(50)).toBeCloseTo(0.175, 4);
        });

        it('returns 0.05 at 60 degrees (end of CRITICAL)', () => {
            expect(getSlopeSpeedMultiplier(60)).toBeCloseTo(0.05, 4);
        });

        it('returns 0.0 at 61 degrees (BLOCKED)', () => {
            expect(getSlopeSpeedMultiplier(61)).toBe(0.0);
        });

        it('returns 0.0 at 90 degrees', () => {
            expect(getSlopeSpeedMultiplier(90)).toBe(0.0);
        });

        it('treats negative angles as absolute value', () => {
            expect(getSlopeSpeedMultiplier(-25)).toBeCloseTo(0.65, 4);
            expect(getSlopeSpeedMultiplier(-70)).toBe(0.0);
        });
    });

    describe('canTraverse', () => {
        it('returns true at 0 degrees', () => {
            expect(canTraverse(0)).toBe(true);
        });

        it('returns true at 10 degrees', () => {
            expect(canTraverse(10)).toBe(true);
        });

        it('returns true at 40 degrees', () => {
            expect(canTraverse(40)).toBe(true);
        });

        it('returns true at exactly 60 degrees', () => {
            expect(canTraverse(60)).toBe(true);
        });

        it('returns false just above 60 degrees', () => {
            expect(canTraverse(60.001)).toBe(false);
        });

        it('returns false at 90 degrees', () => {
            expect(canTraverse(90)).toBe(false);
        });

        it('treats negative angles as absolute value', () => {
            expect(canTraverse(-30)).toBe(true);
            expect(canTraverse(-70)).toBe(false);
        });
    });

    describe('getSlopeEffect', () => {
        it('returns full effect object for FLAT', () => {
            const effect = getSlopeEffect(5);
            expect(effect).toEqual({
                band: 0,
                multiplier: 1.0,
                canTraverse: true,
                label: 'FLAT'
            });
        });

        it('returns full effect object for PENALTY', () => {
            const effect = getSlopeEffect(25);
            expect(effect.band).toBe(1);
            expect(effect.multiplier).toBeCloseTo(0.65, 4);
            expect(effect.canTraverse).toBe(true);
            expect(effect.label).toBe('PENALTY');
        });

        it('returns full effect object for CRITICAL', () => {
            const effect = getSlopeEffect(50);
            expect(effect.band).toBe(2);
            expect(effect.multiplier).toBeCloseTo(0.175, 4);
            expect(effect.canTraverse).toBe(true);
            expect(effect.label).toBe('CRITICAL');
        });

        it('returns full effect object for BLOCKED', () => {
            const effect = getSlopeEffect(75);
            expect(effect).toEqual({
                band: 3,
                multiplier: 0.0,
                canTraverse: false,
                label: 'BLOCKED'
            });
        });
    });
});
