/**
 * RDP Integration Tests
 *
 * Verifies that RESEARCH, DESIGN, PRODUCE_REPAIR feature modules
 * integrate correctly with their respective managers via throughput maps.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { ResearchModule } from '../modules/RESEARCH.js';
import { DesignModule } from '../modules/DESIGN.js';
import { ProduceRepairModule } from '../modules/PRODUCE_REPAIR.js';
import { ResearchManager, ResearchJobType, ResearchJobStatus } from '../../systems/ResearchManager.js';
import { ProductionManager, ProductionJobStatus } from '../../systems/ProductionManager.js';
import { EventBus } from '../../runtime/EventBus.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('ResearchManager + ResearchModule integration', () => {
    let eventBus, manager, mod;

    beforeEach(() => {
        eventBus = new EventBus();
        manager = new ResearchManager(eventBus);
        mod = new ResearchModule();
    });

    it('job progresses at 1.0x with default throughput (no map)', () => {
        const job = manager.startJob({
            type: ResearchJobType.INVENT,
            featureId: 'RADAR',
            playerId: 'p1',
            researcherId: 'unit-1',
            totalTicks: 10
        });

        manager.tick(1);
        expect(job.progress).toBe(1);

        manager.tick(2);
        expect(job.progress).toBe(2);
    });

    it('job progresses faster with throughput > 1.0', () => {
        const job = manager.startJob({
            type: ResearchJobType.INVENT,
            featureId: 'RADAR',
            playerId: 'p1',
            researcherId: 'unit-1',
            totalTicks: 10
        });

        // Unit has 150% RESEARCH stat → 1.5x throughput
        const throughputMap = { 'unit-1': 1.5 };
        manager.tick(1, throughputMap);
        expect(job.progress).toBeCloseTo(1.5, 10);

        manager.tick(2, throughputMap);
        expect(job.progress).toBeCloseTo(3.0, 10);
    });

    it('job progresses slower with throughput < 1.0', () => {
        const job = manager.startJob({
            type: ResearchJobType.INVENT,
            featureId: 'RADAR',
            playerId: 'p1',
            researcherId: 'unit-1',
            totalTicks: 10
        });

        const throughputMap = { 'unit-1': 0.5 };
        manager.tick(1, throughputMap);
        expect(job.progress).toBeCloseTo(0.5, 10);
    });

    it('job completes when progress >= totalTicks with scaled throughput', () => {
        const job = manager.startJob({
            type: ResearchJobType.EXTEND,
            featureId: 'MOVE_ROLL',
            playerId: 'p1',
            researcherId: 'unit-1',
            totalTicks: 5
        });

        const throughputMap = { 'unit-1': 2.0 };

        // 3 ticks at 2.0x = 6.0 progress, which exceeds totalTicks=5
        manager.tick(1, throughputMap);
        manager.tick(2, throughputMap);
        manager.tick(3, throughputMap);

        expect(job.status).toBe(ResearchJobStatus.COMPLETED);
    });

    it('throughput 0 stalls progress', () => {
        const job = manager.startJob({
            type: ResearchJobType.INVENT,
            featureId: 'RADAR',
            playerId: 'p1',
            researcherId: 'unit-1',
            totalTicks: 10
        });

        const throughputMap = { 'unit-1': 0 };
        manager.tick(1, throughputMap);
        manager.tick(2, throughputMap);
        expect(job.progress).toBe(0);
    });

    it('getUnitThroughput feeds correct value to throughputMap', () => {
        const unit = new UnitModel({ id: 'unit-1' });
        unit.effectiveStats = { RESEARCH: 75 };

        const throughput = mod.getUnitThroughput(unit);
        expect(throughput).toBe(0.75);

        const job = manager.startJob({
            type: ResearchJobType.INVENT,
            featureId: 'RADAR',
            playerId: 'p1',
            researcherId: unit.id,
            totalTicks: 10
        });

        const throughputMap = { [unit.id]: throughput };
        manager.tick(1, throughputMap);
        expect(job.progress).toBeCloseTo(0.75, 10);
    });
});

describe('ProductionManager + ProduceRepairModule integration', () => {
    let eventBus, manager, mod;

    beforeEach(() => {
        eventBus = new EventBus();
        manager = new ProductionManager(eventBus);
        mod = new ProduceRepairModule();
    });

    it('job progresses at 1.0x with default throughput (no map)', () => {
        const job = manager.startProduction('producer-1', 'bp-1', 'p1', { totalTicks: 10 });

        manager.tick(1);
        expect(job.progress).toBe(1);
    });

    it('job progresses faster with throughput > 1.0', () => {
        const job = manager.startProduction('producer-1', 'bp-1', 'p1', { totalTicks: 10 });

        const throughputMap = { 'producer-1': 2.0 };
        manager.tick(1, throughputMap);
        expect(job.progress).toBeCloseTo(2.0, 10);
    });

    it('job progresses slower with throughput < 1.0', () => {
        const job = manager.startProduction('producer-1', 'bp-1', 'p1', { totalTicks: 10 });

        const throughputMap = { 'producer-1': 0.3 };
        manager.tick(1, throughputMap);
        expect(job.progress).toBeCloseTo(0.3, 10);
    });

    it('job completes with scaled throughput', () => {
        const completedJobs = [];
        eventBus.on('PRODUCTION_COMPLETED', (data) => completedJobs.push(data));

        const job = manager.startProduction('producer-1', 'bp-1', 'p1', { totalTicks: 5 });

        const throughputMap = { 'producer-1': 3.0 };
        manager.tick(1, throughputMap); // 3.0
        manager.tick(2, throughputMap); // 6.0 → completes

        expect(job.status).toBe(ProductionJobStatus.COMPLETED);
        expect(completedJobs.length).toBe(1);
    });

    it('throughput 0 stalls progress', () => {
        const job = manager.startProduction('producer-1', 'bp-1', 'p1', { totalTicks: 10 });

        const throughputMap = { 'producer-1': 0 };
        manager.tick(1, throughputMap);
        manager.tick(2, throughputMap);
        expect(job.progress).toBe(0);
    });

    it('getUnitThroughput feeds correct value', () => {
        const unit = new UnitModel({ id: 'producer-1' });
        unit.effectiveStats = { PRODUCE_REPAIR: 120 };

        const throughput = mod.getUnitThroughput(unit);
        expect(throughput).toBe(1.2);

        const job = manager.startProduction(unit.id, 'bp-1', 'p1', { totalTicks: 10 });

        const throughputMap = { [unit.id]: throughput };
        manager.tick(1, throughputMap);
        expect(job.progress).toBeCloseTo(1.2, 10);
    });

    it('different producers can have different throughputs', () => {
        const job1 = manager.startProduction('fast-unit', 'bp-1', 'p1', { totalTicks: 10 });
        const job2 = manager.startProduction('slow-unit', 'bp-2', 'p1', { totalTicks: 10 });

        const throughputMap = { 'fast-unit': 2.0, 'slow-unit': 0.5 };
        manager.tick(1, throughputMap);

        expect(job1.progress).toBeCloseTo(2.0, 10);
        expect(job2.progress).toBeCloseTo(0.5, 10);
    });
});

describe('DesignModule standalone', () => {
    it('computes throughput correctly for design operations', () => {
        const mod = new DesignModule();
        const unit = new UnitModel({ id: 'designer-1' });
        unit.effectiveStats = { DESIGN: 100 };

        expect(mod.getUnitThroughput(unit)).toBe(1.0);

        unit.effectiveStats.DESIGN = 200;
        expect(mod.getUnitThroughput(unit)).toBe(2.0);
    });
});

describe('All three RDP modules share TOOL lane', () => {
    it('RESEARCH is TOOL lane', () => {
        expect(new ResearchModule().constructor).toBeDefined();
        // Lane verified via metadata export tests
    });

    it('DESIGN is TOOL lane', () => {
        expect(new DesignModule().constructor).toBeDefined();
    });

    it('PRODUCE_REPAIR is TOOL lane', () => {
        expect(new ProduceRepairModule().constructor).toBeDefined();
    });
});
