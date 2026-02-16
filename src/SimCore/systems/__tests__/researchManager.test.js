import { describe, it, expect, beforeEach } from 'vitest';
import {
    ResearchManager,
    ResearchJobType,
    ResearchJobStatus,
    ResearchEvents,
    RESEARCH_DURATIONS
} from '../ResearchManager.js';
import { EventBus } from '../../runtime/EventBus.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

let eventBus;
let manager;

beforeEach(() => {
    resetEntityIdCounter();
    eventBus = new EventBus();
    manager = new ResearchManager(eventBus);
});

describe('ResearchManager', () => {
    describe('startJob', () => {
        it('creates an INVENT job with deterministic ID', () => {
            const job = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            expect(job.id).toBe(1);
            expect(job.type).toBe(ResearchJobType.INVENT);
            expect(job.featureId).toBe('SUBSURFACE_SCAN');
            expect(job.playerId).toBe('p1');
            expect(job.researcherId).toBe('unit-1');
            expect(job.progress).toBe(0);
            expect(job.totalTicks).toBe(RESEARCH_DURATIONS.INVENT);
            expect(job.status).toBe(ResearchJobStatus.ACTIVE);
        });

        it('creates an EXTEND job with correct duration', () => {
            const job = manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-2'
            });

            expect(job.totalTicks).toBe(RESEARCH_DURATIONS.EXTEND);
            expect(job.totalTicks).toBe(100);
        });

        it('accepts custom totalTicks override', () => {
            const job = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'MATERA_MINING',
                playerId: 'p1',
                researcherId: 'unit-1',
                totalTicks: 50
            });

            expect(job.totalTicks).toBe(50);
        });

        it('emits RESEARCH_STARTED event', () => {
            let emitted = null;
            eventBus.on(ResearchEvents.RESEARCH_STARTED, (payload) => { emitted = payload; });

            const job = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            expect(emitted).not.toBeNull();
            expect(emitted.job.id).toBe(job.id);
        });

        it('assigns sequential IDs', () => {
            const j1 = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });
            const j2 = manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-2'
            });

            expect(j1.id).toBe(1);
            expect(j2.id).toBe(2);
        });
    });

    describe('tick progression', () => {
        it('increments progress by 1 each tick', () => {
            const job = manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            manager.tick(1);
            expect(manager.getJob(job.id).progress).toBe(1);

            manager.tick(2);
            expect(manager.getJob(job.id).progress).toBe(2);

            manager.tick(3);
            expect(manager.getJob(job.id).progress).toBe(3);
        });

        it('completes EXTEND job after 100 ticks', () => {
            const job = manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            for (let i = 1; i <= 100; i++) {
                manager.tick(i);
            }

            expect(manager.getJob(job.id).status).toBe(ResearchJobStatus.COMPLETED);
            expect(manager.getJob(job.id).progress).toBe(100);
        });

        it('completes INVENT job after 200 ticks', () => {
            const job = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            for (let i = 1; i <= 200; i++) {
                manager.tick(i);
            }

            expect(manager.getJob(job.id).status).toBe(ResearchJobStatus.COMPLETED);
            expect(manager.getJob(job.id).progress).toBe(200);
        });

        it('emits RESEARCH_COMPLETED on completion', () => {
            let emitted = null;
            eventBus.on(ResearchEvents.RESEARCH_COMPLETED, (payload) => { emitted = payload; });

            manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            for (let i = 1; i <= 100; i++) {
                manager.tick(i);
            }

            expect(emitted).not.toBeNull();
            expect(emitted.job.status).toBe(ResearchJobStatus.COMPLETED);
        });

        it('does not increment completed jobs', () => {
            manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-1',
                totalTicks: 3
            });

            manager.tick(1);
            manager.tick(2);
            manager.tick(3); // completes
            manager.tick(4); // should not increment further

            expect(manager.getJob(1).progress).toBe(3);
            expect(manager.getJob(1).status).toBe(ResearchJobStatus.COMPLETED);
        });

        it('does not increment cancelled jobs', () => {
            const job = manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            manager.tick(1);
            manager.cancelJob(job.id);
            manager.tick(2);

            expect(manager.getJob(job.id).progress).toBe(1);
        });

        it('advances multiple jobs independently', () => {
            const j1 = manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-1',
                totalTicks: 5
            });
            const j2 = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-2',
                totalTicks: 10
            });

            for (let i = 1; i <= 5; i++) {
                manager.tick(i);
            }

            expect(manager.getJob(j1.id).status).toBe(ResearchJobStatus.COMPLETED);
            expect(manager.getJob(j2.id).status).toBe(ResearchJobStatus.ACTIVE);
            expect(manager.getJob(j2.id).progress).toBe(5);
        });
    });

    describe('getJob / getActiveJobs', () => {
        it('getJob returns job by ID', () => {
            const created = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            const found = manager.getJob(created.id);
            expect(found).toBeDefined();
            expect(found.featureId).toBe('SUBSURFACE_SCAN');
        });

        it('getJob returns undefined for missing ID', () => {
            expect(manager.getJob(999)).toBeUndefined();
        });

        it('getActiveJobs returns only active jobs for player', () => {
            manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });
            manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-2'
            });
            manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'MATERA_MINING',
                playerId: 'p2',
                researcherId: 'unit-3'
            });

            const p1Jobs = manager.getActiveJobs('p1');
            expect(p1Jobs.length).toBe(2);
            expect(p1Jobs.every(j => j.playerId === 'p1')).toBe(true);
        });
    });

    describe('cancelJob', () => {
        it('marks job as CANCELLED', () => {
            const job = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });

            const result = manager.cancelJob(job.id);
            expect(result).toBe(true);
            expect(manager.getJob(job.id).status).toBe(ResearchJobStatus.CANCELLED);
        });

        it('emits RESEARCH_CANCELLED event', () => {
            let emitted = null;
            eventBus.on(ResearchEvents.RESEARCH_CANCELLED, (payload) => { emitted = payload; });

            const job = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });
            manager.cancelJob(job.id);

            expect(emitted).not.toBeNull();
            expect(emitted.job.status).toBe(ResearchJobStatus.CANCELLED);
        });

        it('returns false for non-active job', () => {
            const job = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });
            manager.cancelJob(job.id);

            expect(manager.cancelJob(job.id)).toBe(false);
        });

        it('returns false for unknown ID', () => {
            expect(manager.cancelJob(999)).toBe(false);
        });

        it('cancelled job excluded from getActiveJobs', () => {
            const job = manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });
            manager.cancelJob(job.id);

            expect(manager.getActiveJobs('p1').length).toBe(0);
        });
    });

    describe('serialize / deserialize', () => {
        it('round-trips all jobs', () => {
            manager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-1'
            });
            manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-2'
            });

            // Advance a few ticks
            manager.tick(1);
            manager.tick(2);

            const data = manager.serialize();
            const restored = ResearchManager.deserialize(data, eventBus);

            expect(restored.getActiveJobs('p1').length).toBe(2);
            expect(restored.getJob(1).progress).toBe(2);
            expect(restored.getJob(2).progress).toBe(2);
        });

        it('preserves completed/cancelled status', () => {
            const j1 = manager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                researcherId: 'unit-1',
                totalTicks: 2
            });

            manager.tick(1);
            manager.tick(2); // completes j1

            const data = manager.serialize();
            const restored = ResearchManager.deserialize(data, eventBus);

            expect(restored.getJob(j1.id).status).toBe(ResearchJobStatus.COMPLETED);
            expect(restored.getActiveJobs('p1').length).toBe(0);
        });
    });

    describe('RESEARCH_DURATIONS constants', () => {
        it('INVENT is 200 ticks', () => {
            expect(RESEARCH_DURATIONS.INVENT).toBe(200);
        });

        it('EXTEND is 100 ticks', () => {
            expect(RESEARCH_DURATIONS.EXTEND).toBe(100);
        });
    });
});
