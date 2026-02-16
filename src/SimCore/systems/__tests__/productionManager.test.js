import { describe, it, expect, beforeEach } from 'vitest';
import { ProductionManager, ProductionJobStatus, ProductionEvents } from '../ProductionManager.js';
import { EventBus } from '../../runtime/EventBus.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

function createManager() {
    const eventBus = new EventBus();
    const manager = new ProductionManager(eventBus);
    return { manager, eventBus };
}

describe('ProductionManager', () => {
    describe('calculateCost', () => {
        it('returns base 10 ticks for designPct 100', () => {
            const { manager } = createManager();
            expect(manager.calculateCost(100)).toBe(10);
        });

        it('scales with designPct', () => {
            const { manager } = createManager();
            expect(manager.calculateCost(200)).toBe(20);
            expect(manager.calculateCost(60)).toBe(6);
        });

        it('returns at least 1 tick', () => {
            const { manager } = createManager();
            expect(manager.calculateCost(0)).toBe(1);
        });
    });

    describe('startProduction', () => {
        it('creates a job in the producer queue', () => {
            const { manager } = createManager();
            const job = manager.startProduction('producer-1', 'bp-1', 'player-1');

            expect(job.blueprintId).toBe('bp-1');
            expect(job.producerId).toBe('producer-1');
            expect(job.playerId).toBe('player-1');
            expect(job.progress).toBe(0);
            expect(job.status).toBe(ProductionJobStatus.ACTIVE);
        });

        it('first job is ACTIVE, subsequent are QUEUED', () => {
            const { manager } = createManager();
            const job1 = manager.startProduction('producer-1', 'bp-1', 'player-1');
            const job2 = manager.startProduction('producer-1', 'bp-2', 'player-1');

            expect(job1.status).toBe(ProductionJobStatus.ACTIVE);
            expect(job2.status).toBe(ProductionJobStatus.QUEUED);
        });

        it('emits PRODUCTION_STARTED event', () => {
            const { manager, eventBus } = createManager();
            const events = [];
            eventBus.on(ProductionEvents.PRODUCTION_STARTED, (data) => events.push(data));

            manager.startProduction('producer-1', 'bp-1', 'player-1');

            expect(events.length).toBe(1);
            expect(events[0].job.blueprintId).toBe('bp-1');
        });

        it('respects totalTicks override', () => {
            const { manager } = createManager();
            const job = manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 5 });

            expect(job.totalTicks).toBe(5);
        });

        it('calculates cost from designPct option', () => {
            const { manager } = createManager();
            const job = manager.startProduction('producer-1', 'bp-1', 'player-1', { designPct: 200 });

            expect(job.totalTicks).toBe(20);
        });
    });

    describe('tick progression', () => {
        it('increments progress by 1 per tick', () => {
            const { manager } = createManager();
            const job = manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 5 });

            manager.tick(1);
            expect(manager.getJob(job.id).progress).toBe(1);

            manager.tick(2);
            expect(manager.getJob(job.id).progress).toBe(2);
        });

        it('completes job after totalTicks', () => {
            const { manager } = createManager();
            const job = manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 3 });

            manager.tick(1);
            manager.tick(2);
            const completed = manager.tick(3);

            expect(completed.length).toBe(1);
            expect(completed[0].id).toBe(job.id);
            expect(manager.getJob(job.id).status).toBe(ProductionJobStatus.COMPLETED);
        });

        it('emits PRODUCTION_COMPLETED on finish', () => {
            const { manager, eventBus } = createManager();
            const events = [];
            eventBus.on(ProductionEvents.PRODUCTION_COMPLETED, (data) => events.push(data));

            manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 2 });
            manager.tick(1);
            manager.tick(2);

            expect(events.length).toBe(1);
            expect(events[0].blueprintId).toBe('bp-1');
            expect(events[0].producerId).toBe('producer-1');
            expect(events[0].playerId).toBe('player-1');
        });

        it('activates next job in queue after completion', () => {
            const { manager } = createManager();
            manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 2 });
            const job2 = manager.startProduction('producer-1', 'bp-2', 'player-1', { totalTicks: 3 });

            expect(job2.status).toBe(ProductionJobStatus.QUEUED);

            manager.tick(1);
            manager.tick(2); // First job completes

            expect(manager.getJob(job2.id).status).toBe(ProductionJobStatus.ACTIVE);
        });

        it('processes second job to completion after first', () => {
            const { manager } = createManager();
            manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 2 });
            const job2 = manager.startProduction('producer-1', 'bp-2', 'player-1', { totalTicks: 2 });

            manager.tick(1);
            manager.tick(2); // Job 1 completes, job 2 activates
            manager.tick(3);
            const completed = manager.tick(4); // Job 2 completes

            expect(completed.length).toBe(1);
            expect(completed[0].id).toBe(job2.id);
        });
    });

    describe('multiple producers', () => {
        it('processes jobs independently per producer', () => {
            const { manager } = createManager();
            const j1 = manager.startProduction('prod-A', 'bp-1', 'player-1', { totalTicks: 3 });
            const j2 = manager.startProduction('prod-B', 'bp-2', 'player-1', { totalTicks: 2 });

            expect(j1.status).toBe(ProductionJobStatus.ACTIVE);
            expect(j2.status).toBe(ProductionJobStatus.ACTIVE);

            manager.tick(1);
            const completed = manager.tick(2);

            // Producer B finishes first
            expect(completed.length).toBe(1);
            expect(completed[0].producerId).toBe('prod-B');

            const completed2 = manager.tick(3);
            expect(completed2.length).toBe(1);
            expect(completed2[0].producerId).toBe('prod-A');
        });
    });

    describe('cancelProduction', () => {
        it('cancels an active job', () => {
            const { manager } = createManager();
            const job = manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 10 });

            const result = manager.cancelProduction(job.id);

            expect(result).toBe(true);
            expect(manager.getJob(job.id).status).toBe(ProductionJobStatus.CANCELLED);
        });

        it('cancels a queued job', () => {
            const { manager } = createManager();
            manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 10 });
            const job2 = manager.startProduction('producer-1', 'bp-2', 'player-1', { totalTicks: 5 });

            const result = manager.cancelProduction(job2.id);

            expect(result).toBe(true);
            expect(manager.getQueue('producer-1').length).toBe(1);
        });

        it('activates next job when active is cancelled', () => {
            const { manager } = createManager();
            const job1 = manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 10 });
            const job2 = manager.startProduction('producer-1', 'bp-2', 'player-1', { totalTicks: 5 });

            manager.cancelProduction(job1.id);

            expect(manager.getJob(job2.id).status).toBe(ProductionJobStatus.ACTIVE);
        });

        it('emits PRODUCTION_CANCELLED event', () => {
            const { manager, eventBus } = createManager();
            const events = [];
            eventBus.on(ProductionEvents.PRODUCTION_CANCELLED, (data) => events.push(data));

            const job = manager.startProduction('producer-1', 'bp-1', 'player-1');
            manager.cancelProduction(job.id);

            expect(events.length).toBe(1);
        });

        it('returns false for unknown job', () => {
            const { manager } = createManager();
            expect(manager.cancelProduction(999)).toBe(false);
        });

        it('returns false for already completed job', () => {
            const { manager } = createManager();
            const job = manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 1 });
            manager.tick(1);

            expect(manager.cancelProduction(job.id)).toBe(false);
        });
    });

    describe('getQueue / getActiveJobs', () => {
        it('getQueue returns jobs for a producer', () => {
            const { manager } = createManager();
            manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 10 });
            manager.startProduction('producer-1', 'bp-2', 'player-1', { totalTicks: 5 });

            const queue = manager.getQueue('producer-1');
            expect(queue.length).toBe(2);
            expect(queue[0].blueprintId).toBe('bp-1');
            expect(queue[1].blueprintId).toBe('bp-2');
        });

        it('getQueue returns empty for unknown producer', () => {
            const { manager } = createManager();
            expect(manager.getQueue('nonexistent')).toEqual([]);
        });

        it('getActiveJobs returns active/queued for a player', () => {
            const { manager } = createManager();
            manager.startProduction('prod-A', 'bp-1', 'player-1', { totalTicks: 10 });
            manager.startProduction('prod-B', 'bp-2', 'player-1', { totalTicks: 5 });
            manager.startProduction('prod-C', 'bp-3', 'player-2', { totalTicks: 8 });

            const p1Jobs = manager.getActiveJobs('player-1');
            const p2Jobs = manager.getActiveJobs('player-2');

            expect(p1Jobs.length).toBe(2);
            expect(p2Jobs.length).toBe(1);
        });
    });

    describe('serialization roundtrip', () => {
        it('serializes and deserializes correctly', () => {
            const { manager, eventBus } = createManager();
            manager.startProduction('producer-1', 'bp-1', 'player-1', { totalTicks: 10 });
            manager.startProduction('producer-1', 'bp-2', 'player-1', { totalTicks: 5 });
            manager.tick(1);
            manager.tick(2);

            const serialized = manager.serialize();
            const json = JSON.stringify(serialized);
            const parsed = JSON.parse(json);
            const restored = ProductionManager.deserialize(parsed, eventBus);

            const queue = restored.getQueue('producer-1');
            expect(queue.length).toBe(2);
            expect(queue[0].progress).toBe(2);
            expect(queue[0].status).toBe(ProductionJobStatus.ACTIVE);
            expect(queue[1].status).toBe(ProductionJobStatus.QUEUED);
        });
    });
});
