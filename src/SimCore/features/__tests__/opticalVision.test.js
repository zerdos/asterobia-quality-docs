import { describe, it, expect, beforeEach } from 'vitest';
import { OpticalVisionModule, OPTICAL_VISION_ID, OPTICAL_VISION_LANE } from '../modules/OPTICAL_VISION.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('OPTICAL_VISION module metadata', () => {
    it('exports correct feature ID', () => {
        expect(OPTICAL_VISION_ID).toBe('OPTICAL_VISION');
    });

    it('exports correct lane', () => {
        expect(OPTICAL_VISION_LANE).toBe('PERCEPTION');
    });
});

describe('OpticalVisionModule', () => {
    let mod;

    beforeEach(() => {
        mod = new OpticalVisionModule();
    });

    describe('default constructor values', () => {
        it('has minRadius of 5', () => {
            expect(mod.minRadius).toBe(5);
        });

        it('has maxRadius of 40', () => {
            expect(mod.maxRadius).toBe(40);
        });
    });

    describe('custom constructor options', () => {
        it('accepts custom minRadius and maxRadius', () => {
            const custom = new OpticalVisionModule({ minRadius: 10, maxRadius: 80 });
            expect(custom.minRadius).toBe(10);
            expect(custom.maxRadius).toBe(80);
        });

        it('custom min/max affects computeRadius output', () => {
            const custom = new OpticalVisionModule({ minRadius: 10, maxRadius: 60 });
            // stat=100 → normalized=1.0 → 10 + 50*1.0 = 60
            expect(custom.computeRadius(100)).toBeCloseTo(60, 4);
        });
    });

    describe('computeRadius', () => {
        it('returns 0 for stat=0', () => {
            expect(mod.computeRadius(0)).toBe(0);
        });

        it('returns minRadius region at very low stat (stat=1)', () => {
            // normalized = 0.01, result = 5 + 35*0.01 = 5.35
            expect(mod.computeRadius(1)).toBeCloseTo(5.35, 4);
        });

        it('interpolates linearly at stat=25', () => {
            // normalized = 0.25, result = 5 + 35*0.25 = 13.75
            expect(mod.computeRadius(25)).toBeCloseTo(13.75, 4);
        });

        it('interpolates linearly at stat=50 (midpoint)', () => {
            // normalized = 0.5, result = 5 + 35*0.5 = 22.5
            expect(mod.computeRadius(50)).toBeCloseTo(22.5, 4);
        });

        it('interpolates linearly at stat=75', () => {
            // normalized = 0.75, result = 5 + 35*0.75 = 31.25
            expect(mod.computeRadius(75)).toBeCloseTo(31.25, 4);
        });

        it('returns maxRadius at stat=100', () => {
            // normalized = 1.0, result = 5 + 35*1.0 + 0 = 40
            expect(mod.computeRadius(100)).toBeCloseTo(40, 4);
        });

        it('provides bonus beyond 100% (stat=125)', () => {
            // normalized = 1.25, result = 5 + 35*1.0 + 8*0.25 = 42
            expect(mod.computeRadius(125)).toBeCloseTo(42, 4);
        });

        it('provides bonus beyond 100% (stat=150)', () => {
            // normalized = 1.5, result = 5 + 35*1.0 + 8*0.5 = 44
            expect(mod.computeRadius(150)).toBeCloseTo(44, 4);
        });

        it('caps at 150% — stat=200 equals stat=150', () => {
            // normalized capped at 1.5
            const at150 = mod.computeRadius(150);
            const at200 = mod.computeRadius(200);
            expect(at200).toBeCloseTo(at150, 4);
            expect(at200).toBeCloseTo(44, 4);
        });

        it('treats negative stat as 0', () => {
            expect(mod.computeRadius(-10)).toBe(0);
            expect(mod.computeRadius(-100)).toBe(0);
        });

        it('handles stat=10 correctly', () => {
            // normalized = 0.1, result = 5 + 35*0.1 = 8.5
            expect(mod.computeRadius(10)).toBeCloseTo(8.5, 4);
        });

        it('handles stat=90 correctly', () => {
            // normalized = 0.9, result = 5 + 35*0.9 = 36.5
            expect(mod.computeRadius(90)).toBeCloseTo(36.5, 4);
        });
    });

    describe('getVisionRadius', () => {
        it('reads from unit.effectiveStats.OPTICAL_VISION', () => {
            const unit = new UnitModel({ id: 'test-unit-1' });
            unit.effectiveStats.OPTICAL_VISION = 100;
            expect(mod.getVisionRadius(unit)).toBeCloseTo(40, 4);
        });

        it('returns 0 for unit with OPTICAL_VISION=0', () => {
            const unit = new UnitModel({ id: 'test-unit-2' });
            unit.effectiveStats.OPTICAL_VISION = 0;
            expect(mod.getVisionRadius(unit)).toBe(0);
        });

        it('returns 0 for unit with no OPTICAL_VISION stat', () => {
            const unit = new UnitModel({ id: 'test-unit-3' });
            unit.effectiveStats = {};
            expect(mod.getVisionRadius(unit)).toBe(0);
        });

        it('returns 0 for unit with no effectiveStats at all', () => {
            const unit = new UnitModel({ id: 'test-unit-4' });
            unit.effectiveStats = undefined;
            expect(mod.getVisionRadius(unit)).toBe(0);
        });

        it('works with real UnitModel instance at default stats', () => {
            // UnitModel defaults effectiveStats.OPTICAL_VISION to 100
            const unit = new UnitModel({ id: 'test-unit-5' });
            expect(mod.getVisionRadius(unit)).toBeCloseTo(40, 4);
        });

        it('works with partial allocation (stat=50)', () => {
            const unit = new UnitModel({ id: 'test-unit-6' });
            unit.effectiveStats.OPTICAL_VISION = 50;
            expect(mod.getVisionRadius(unit)).toBeCloseTo(22.5, 4);
        });

        it('works with boosted allocation (stat=120)', () => {
            const unit = new UnitModel({ id: 'test-unit-7' });
            unit.effectiveStats.OPTICAL_VISION = 120;
            // normalized = 1.2, result = 5 + 35 + 8*0.2 = 41.6
            expect(mod.getVisionRadius(unit)).toBeCloseTo(41.6, 4);
        });
    });
});
