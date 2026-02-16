import { describe, it, expect, beforeEach } from 'vitest';
import { DesignModule, DESIGN_ID, DESIGN_LANE } from '../modules/DESIGN.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('DESIGN module metadata', () => {
    it('exports correct feature ID', () => {
        expect(DESIGN_ID).toBe('DESIGN');
    });

    it('exports correct lane (TOOL)', () => {
        expect(DESIGN_LANE).toBe('TOOL');
    });
});

describe('DesignModule.computeThroughput', () => {
    let mod;

    beforeEach(() => {
        mod = new DesignModule();
    });

    it('returns 0 for stat=0', () => {
        expect(mod.computeThroughput(0)).toBe(0);
    });

    it('returns 0 for negative stat', () => {
        expect(mod.computeThroughput(-10)).toBe(0);
    });

    it('returns 0.5 for stat=50', () => {
        expect(mod.computeThroughput(50)).toBe(0.5);
    });

    it('returns 1.0 for stat=100 (baseline)', () => {
        expect(mod.computeThroughput(100)).toBe(1.0);
    });

    it('returns 1.5 for stat=150', () => {
        expect(mod.computeThroughput(150)).toBe(1.5);
    });

    it('returns 0.25 for stat=25', () => {
        expect(mod.computeThroughput(25)).toBe(0.25);
    });

    it('scales linearly', () => {
        const at50 = mod.computeThroughput(50);
        const at100 = mod.computeThroughput(100);
        expect(at50).toBeCloseTo(at100 / 2, 10);
    });
});

describe('DesignModule.getUnitThroughput', () => {
    let mod;

    beforeEach(() => {
        mod = new DesignModule();
    });

    it('reads from unit.effectiveStats.DESIGN', () => {
        const unit = new UnitModel({ id: 'd-1' });
        unit.effectiveStats = { DESIGN: 120 };
        expect(mod.getUnitThroughput(unit)).toBe(1.2);
    });

    it('returns 0 for unit with no DESIGN stat', () => {
        const unit = new UnitModel({ id: 'd-2' });
        unit.effectiveStats = {};
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });

    it('returns 0 for unit with DESIGN=0', () => {
        const unit = new UnitModel({ id: 'd-3' });
        unit.effectiveStats = { DESIGN: 0 };
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });

    it('handles missing effectiveStats', () => {
        const unit = new UnitModel({ id: 'd-4' });
        unit.effectiveStats = undefined;
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });
});
