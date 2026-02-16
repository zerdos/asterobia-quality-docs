import { describe, it, expect, beforeEach } from 'vitest';
import { ProduceRepairModule, PRODUCE_REPAIR_ID, PRODUCE_REPAIR_LANE } from '../modules/PRODUCE_REPAIR.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('PRODUCE_REPAIR module metadata', () => {
    it('exports correct feature ID', () => {
        expect(PRODUCE_REPAIR_ID).toBe('PRODUCE_REPAIR');
    });

    it('exports correct lane (TOOL)', () => {
        expect(PRODUCE_REPAIR_LANE).toBe('TOOL');
    });
});

describe('ProduceRepairModule.computeThroughput', () => {
    let mod;

    beforeEach(() => {
        mod = new ProduceRepairModule();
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

describe('ProduceRepairModule.getUnitThroughput', () => {
    let mod;

    beforeEach(() => {
        mod = new ProduceRepairModule();
    });

    it('reads from unit.effectiveStats.PRODUCE_REPAIR', () => {
        const unit = new UnitModel({ id: 'p-1' });
        unit.effectiveStats = { PRODUCE_REPAIR: 80 };
        expect(mod.getUnitThroughput(unit)).toBe(0.8);
    });

    it('returns 0 for unit with no PRODUCE_REPAIR stat', () => {
        const unit = new UnitModel({ id: 'p-2' });
        unit.effectiveStats = {};
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });

    it('returns 0 for unit with PRODUCE_REPAIR=0', () => {
        const unit = new UnitModel({ id: 'p-3' });
        unit.effectiveStats = { PRODUCE_REPAIR: 0 };
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });

    it('handles missing effectiveStats', () => {
        const unit = new UnitModel({ id: 'p-4' });
        unit.effectiveStats = undefined;
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });
});
