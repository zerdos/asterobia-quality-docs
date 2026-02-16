import { describe, it, expect, beforeEach } from 'vitest';
import { ResearchModule, RESEARCH_ID, RESEARCH_LANE } from '../modules/RESEARCH.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('RESEARCH module metadata', () => {
    it('exports correct feature ID', () => {
        expect(RESEARCH_ID).toBe('RESEARCH');
    });

    it('exports correct lane (TOOL)', () => {
        expect(RESEARCH_LANE).toBe('TOOL');
    });
});

describe('ResearchModule.computeThroughput', () => {
    let mod;

    beforeEach(() => {
        mod = new ResearchModule();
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

describe('ResearchModule.getUnitThroughput', () => {
    let mod;

    beforeEach(() => {
        mod = new ResearchModule();
    });

    it('reads from unit.effectiveStats.RESEARCH', () => {
        const unit = new UnitModel({ id: 'r-1' });
        unit.effectiveStats = { RESEARCH: 75 };
        expect(mod.getUnitThroughput(unit)).toBe(0.75);
    });

    it('returns 0 for unit with no RESEARCH stat', () => {
        const unit = new UnitModel({ id: 'r-2' });
        unit.effectiveStats = {};
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });

    it('returns 0 for unit with RESEARCH=0', () => {
        const unit = new UnitModel({ id: 'r-3' });
        unit.effectiveStats = { RESEARCH: 0 };
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });

    it('handles missing effectiveStats', () => {
        const unit = new UnitModel({ id: 'r-4' });
        unit.effectiveStats = undefined;
        expect(mod.getUnitThroughput(unit)).toBe(0);
    });
});
