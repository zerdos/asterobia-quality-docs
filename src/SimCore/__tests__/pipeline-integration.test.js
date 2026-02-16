/**
 * pipeline-integration.test.js - GRFDTRDPU end-to-end integration test
 *
 * Exercises the full pipeline:
 *   Goal → Research → Feature-unlock → Design → Type → Recruit →
 *   Deploy → Production → Upgrade
 *
 * Uses real system instances wired through EventBus.
 * Verifies cross-system event flow and state transitions.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../runtime/EventBus.js';
import { resetEntityIdCounter } from '../runtime/IdGenerator.js';
import { resetGlobalRNG } from '../runtime/SeededRNG.js';

import { GoalManager, GoalStatus, GoalEvents } from '../systems/GoalManager.js';
import {
    ResearchManager, ResearchJobType, ResearchJobStatus, ResearchEvents, RESEARCH_DURATIONS
} from '../systems/ResearchManager.js';
import { TrainingManager, TrainingStatus, TrainingEvents, TRAINING_DURATION } from '../systems/TrainingManager.js';
import { DesignManager, DesignEvents } from '../systems/DesignManager.js';
import {
    ProductionManager, ProductionJobStatus, ProductionEvents
} from '../systems/ProductionManager.js';
import { DepositRegistry } from '../economy/DepositRegistry.js';
import { PileManager } from '../economy/PileManager.js';
import { CommandLog } from '../replay/CommandLog.js';

describe('GRFDTRDPU Pipeline Integration', () => {
    let eventBus;
    let goalManager;
    let researchManager;
    let trainingManager;
    let designManager;
    let productionManager;
    let depositRegistry;
    let pileManager;
    let commandLog;
    let events;

    beforeEach(() => {
        resetEntityIdCounter();
        resetGlobalRNG(12345);

        eventBus = new EventBus();
        goalManager = new GoalManager(eventBus);
        researchManager = new ResearchManager(eventBus);
        trainingManager = new TrainingManager(eventBus);
        designManager = new DesignManager(eventBus);
        productionManager = new ProductionManager(eventBus);
        depositRegistry = new DepositRegistry();
        pileManager = new PileManager();
        commandLog = new CommandLog();

        // Collect all events for verification
        events = [];
        const allEventTypes = [
            ...Object.values(GoalEvents),
            ...Object.values(ResearchEvents),
            ...Object.values(TrainingEvents),
            ...Object.values(DesignEvents),
            ...Object.values(ProductionEvents)
        ];
        for (const eventType of allEventTypes) {
            eventBus.on(eventType, (data) => {
                events.push({ type: eventType, data });
            });
        }
    });

    describe('Goal → Research → Feature Unlock flow', () => {
        it('creates a goal, runs research to completion, and completes goal', () => {
            // G: Create a goal to unlock SUBSURFACE_SCAN
            const goal = goalManager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            expect(goal).not.toBeNull();
            expect(goal.status).toBe(GoalStatus.ACTIVE);

            // R: Start INVENT research
            const researchJob = researchManager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: 'p1',
                researcherId: 'unit-researcher-1'
            });
            expect(researchJob.status).toBe(ResearchJobStatus.ACTIVE);
            expect(researchJob.totalTicks).toBe(RESEARCH_DURATIONS[ResearchJobType.INVENT]);

            // Advance research to completion
            for (let t = 0; t < researchJob.totalTicks; t++) {
                researchManager.tick(t);
            }

            expect(researchJob.status).toBe(ResearchJobStatus.COMPLETED);

            // Complete the goal
            const completed = goalManager.completeGoal(goal.id);
            expect(completed).toBe(true);
            expect(goal.status).toBe(GoalStatus.COMPLETED);

            // Verify event sequence
            const goalCreated = events.find(e => e.type === GoalEvents.GOAL_CREATED);
            const researchStarted = events.find(e => e.type === ResearchEvents.RESEARCH_STARTED);
            const researchCompleted = events.find(e => e.type === ResearchEvents.RESEARCH_COMPLETED);
            const goalCompleted = events.find(e => e.type === GoalEvents.GOAL_COMPLETED);

            expect(goalCreated).toBeDefined();
            expect(researchStarted).toBeDefined();
            expect(researchCompleted).toBeDefined();
            expect(goalCompleted).toBeDefined();
        });

        it('deduplicates same goal within cooldown window', () => {
            const goal1 = goalManager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            expect(goal1).not.toBeNull();

            // Same goal within cooldown should be deduped
            const goal2 = goalManager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 100
            });
            expect(goal2).toBeNull();

            // Different target should not be deduped
            const goal3 = goalManager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 5,
                playerId: 'p1',
                targetFeatureId: 'OPTICAL_VISION',
                currentTick: 100
            });
            expect(goal3).not.toBeNull();
        });
    });

    describe('Research → EXTEND flow', () => {
        it('EXTEND research completes in fewer ticks than INVENT', () => {
            const inventJob = researchManager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                researcherId: 'unit-r1'
            });
            const extendJob = researchManager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                researcherId: 'unit-r2'
            });

            expect(inventJob.totalTicks).toBe(200);
            expect(extendJob.totalTicks).toBe(100);

            // Run 100 ticks: extend should complete, invent should not
            for (let t = 0; t < 100; t++) {
                researchManager.tick(t);
            }

            expect(extendJob.status).toBe(ResearchJobStatus.COMPLETED);
            expect(inventJob.status).toBe(ResearchJobStatus.ACTIVE);
            expect(inventJob.progress).toBe(100);
        });
    });

    describe('Feature → Design → Type → Production flow', () => {
        it('creates a blueprint, validates it, and produces a unit', () => {
            // D: Create a blueprint
            const { blueprint, errors } = designManager.createBlueprint('p1', {
                name: 'Heavy Scout',
                allocations: { MOVE_ROLL: 0.50, OPTICAL_VISION: 0.50 }
            });
            expect(errors).toHaveLength(0);
            expect(blueprint).not.toBeNull();
            expect(blueprint.name).toBe('Heavy Scout');

            // T: Type is already encoded in the blueprint

            // R: Start production
            const prodJob = productionManager.startProduction(
                'factory-unit-1',
                blueprint.id,
                'p1',
                { totalTicks: 10 }
            );
            expect(prodJob.status).toBe(ProductionJobStatus.ACTIVE);

            // P: Run production to completion
            const completedJobs = [];
            for (let t = 0; t < 10; t++) {
                const done = productionManager.tick(t);
                completedJobs.push(...done);
            }

            expect(completedJobs.length).toBe(1);
            expect(completedJobs[0].blueprintId).toBe(blueprint.id);
            expect(completedJobs[0].status).toBe(ProductionJobStatus.COMPLETED);

            // Verify events
            const bpCreated = events.find(e => e.type === DesignEvents.BLUEPRINT_CREATED);
            const prodStarted = events.find(e => e.type === ProductionEvents.PRODUCTION_STARTED);
            const prodCompleted = events.find(e => e.type === ProductionEvents.PRODUCTION_COMPLETED);

            expect(bpCreated).toBeDefined();
            expect(bpCreated.data.playerId).toBe('p1');
            expect(prodStarted).toBeDefined();
            expect(prodCompleted).toBeDefined();
            expect(prodCompleted.data.blueprintId).toBe(blueprint.id);
        });

        it('rejects invalid blueprint allocations', () => {
            // Below minimum allocation
            const result1 = designManager.createBlueprint('p1', {
                name: 'Bad',
                allocations: { MOVE_ROLL: 0.10, OPTICAL_VISION: 0.90 }
            });
            expect(result1.errors.length).toBeGreaterThan(0);
            expect(result1.blueprint).toBeNull();

            // Sum not 100%
            const result2 = designManager.createBlueprint('p1', {
                name: 'Bad2',
                allocations: { MOVE_ROLL: 0.25, OPTICAL_VISION: 0.25 }
            });
            expect(result2.errors.length).toBeGreaterThan(0);
            expect(result2.blueprint).toBeNull();
        });

        it('production queue processes jobs in order', () => {
            const { blueprint: bp1 } = designManager.createBlueprint('p1', {
                name: 'Type A',
                allocations: { MOVE_ROLL: 0.50, OPTICAL_VISION: 0.50 }
            });
            const { blueprint: bp2 } = designManager.createBlueprint('p1', {
                name: 'Type B',
                allocations: { MOVE_ROLL: 0.50, WPN_SHOOT: 0.50 }
            });

            // Queue two jobs on same producer
            const job1 = productionManager.startProduction('fac-1', bp1.id, 'p1', { totalTicks: 5 });
            const job2 = productionManager.startProduction('fac-1', bp2.id, 'p1', { totalTicks: 5 });

            expect(job1.status).toBe(ProductionJobStatus.ACTIVE);
            expect(job2.status).toBe(ProductionJobStatus.QUEUED);

            // Run 5 ticks: job1 completes, job2 activates
            for (let t = 0; t < 5; t++) {
                productionManager.tick(t);
            }
            expect(job1.status).toBe(ProductionJobStatus.COMPLETED);
            expect(job2.status).toBe(ProductionJobStatus.ACTIVE);

            // Run 5 more ticks: job2 completes
            for (let t = 5; t < 10; t++) {
                productionManager.tick(t);
            }
            expect(job2.status).toBe(ProductionJobStatus.COMPLETED);
        });
    });

    describe('Training flow', () => {
        it('starts training session and completes with outcome', () => {
            const session = trainingManager.startTraining({
                unitId: 'unit-scout-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                currentLevel: 1.0,
                outcomeSlider: 0.0, // safe
                totalTicks: 10
            });

            expect(session.status).toBe(TrainingStatus.ACTIVE);

            // Run to completion
            for (let t = 0; t < 10; t++) {
                trainingManager.tick(t);
            }

            expect(session.status).toBe(TrainingStatus.COMPLETED);

            // Verify TRAINING_COMPLETED event with outcome
            const completedEvent = events.find(e => e.type === TrainingEvents.TRAINING_COMPLETED);
            expect(completedEvent).toBeDefined();
            expect(completedEvent.data.outcome).toBeDefined();
            // Safe slider = guaranteed +0.1 gain
            expect(completedEvent.data.outcome.gain).toBe(0.1);
            expect(completedEvent.data.outcome.regressed).toBe(false);
        });

        it('can cancel training mid-progress', () => {
            const session = trainingManager.startTraining({
                unitId: 'unit-1',
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                totalTicks: 100
            });

            // Advance halfway
            for (let t = 0; t < 50; t++) {
                trainingManager.tick(t);
            }
            expect(session.progress).toBe(50);

            const cancelled = trainingManager.cancelTraining(session.id);
            expect(cancelled).toBe(true);
            expect(session.status).toBe(TrainingStatus.CANCELLED);

            // Further ticks should not advance cancelled session
            trainingManager.tick(50);
            expect(session.progress).toBe(50);
        });
    });

    describe('Economy: Deposit → Pile flow', () => {
        it('depletes deposit and fills pile', () => {
            const deposit = depositRegistry.addDeposit({
                position: { x: 1, y: 0, z: 0 },
                resourceType: 'MATERA',
                amount: 500
            });

            const pile = pileManager.createPile({
                position: { x: 1.1, y: 0, z: 0 },
                resourceType: 'MATERA',
                amount: 0,
                maxAmount: 200
            });

            // Simulate mining: deplete from deposit, add to pile
            const mined = depositRegistry.depleteDeposit(deposit.id, 100);
            expect(mined).toBe(100);
            expect(deposit.amount).toBe(400);

            const added = pileManager.addToPile(pile.id, mined);
            expect(added).toBe(100);
            expect(pile.amount).toBe(100);
        });

        it('deposit discovery tracking', () => {
            const deposit = depositRegistry.addDeposit({
                position: { x: 2, y: 0, z: 0 },
                amount: 300
            });

            expect(depositRegistry.discoverDeposit(deposit.id, 'p1')).toBe(true);
            expect(depositRegistry.discoverDeposit(deposit.id, 'p1')).toBe(false); // already known
            expect(depositRegistry.discoverDeposit(deposit.id, 'p2')).toBe(true);

            const p1Deposits = depositRegistry.getAllDiscoveredBy('p1');
            expect(p1Deposits.length).toBe(1);
        });

        it('pile capacity clamping', () => {
            const pile = pileManager.createPile({
                position: { x: 0, y: 0, z: 0 },
                amount: 90,
                maxAmount: 100
            });

            // Try to add more than capacity
            const added = pileManager.addToPile(pile.id, 50);
            expect(added).toBe(10); // only 10 space available
            expect(pile.amount).toBe(100);
        });
    });

    describe('CommandLog integration', () => {
        it('records pipeline commands for replay', () => {
            // Simulate recording pipeline-related commands
            commandLog.record(0, { type: 'CREATE_GOAL', playerId: 'p1', featureId: 'SUBSURFACE_SCAN' });
            commandLog.record(5, { type: 'START_RESEARCH', playerId: 'p1', featureId: 'SUBSURFACE_SCAN' });
            commandLog.record(205, { type: 'CREATE_BLUEPRINT', playerId: 'p1', name: 'Scout' });
            commandLog.record(210, { type: 'START_PRODUCTION', playerId: 'p1', blueprintId: 'bp-1' });

            expect(commandLog.size()).toBe(4);
            expect(commandLog.getMaxTick()).toBe(210);

            const tick5 = commandLog.getEntriesForTick(5);
            expect(tick5.length).toBe(1);
            expect(tick5[0].command.type).toBe('START_RESEARCH');
        });

        it('serializes and deserializes command log', () => {
            commandLog.record(10, { type: 'MOVE', x: 1, y: 0, z: 0 });
            commandLog.record(20, { type: 'ATTACK', targetId: 'e1' });

            const serialized = commandLog.serialize();
            const restored = CommandLog.deserialize(serialized);

            expect(restored.size()).toBe(2);
            expect(restored.getMaxTick()).toBe(20);
            expect(restored.getEntriesForTick(10)[0].command.type).toBe('MOVE');
        });
    });

    describe('Full pipeline: Goal → Research → Design → Production', () => {
        it('runs the complete GRFDTRDPU pipeline end-to-end', () => {
            const PLAYER = 'p1';
            let currentTick = 0;

            // === G: Goal ===
            const goal = goalManager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: PLAYER,
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick
            });
            commandLog.record(currentTick, { type: 'CREATE_GOAL', goalId: goal.id });

            // === R: Research (INVENT) ===
            const researchJob = researchManager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'SUBSURFACE_SCAN',
                playerId: PLAYER,
                researcherId: 'unit-r1',
                totalTicks: 20 // shortened for test
            });
            commandLog.record(currentTick, { type: 'START_RESEARCH', jobId: researchJob.id });

            // Advance research to completion
            for (let i = 0; i < 20; i++) {
                researchManager.tick(currentTick);
                goalManager.tick(currentTick);
                currentTick++;
            }

            expect(researchJob.status).toBe(ResearchJobStatus.COMPLETED);
            goalManager.completeGoal(goal.id);

            // === F: Feature Unlock ===
            // (In real game, EventBus listener would mark feature as UNLOCKED in FeatureRegistry)

            // === D: Design ===
            const { blueprint } = designManager.createBlueprint(PLAYER, {
                name: 'Scanner Unit',
                allocations: { SUBSURFACE_SCAN: 0.50, MOVE_ROLL: 0.50 }
            });
            expect(blueprint).not.toBeNull();
            commandLog.record(currentTick, { type: 'CREATE_BLUEPRINT', blueprintId: blueprint.id });

            // === T: Training (optional improvement) ===
            const trainingSession = trainingManager.startTraining({
                unitId: 'unit-existing-1',
                featureId: 'MOVE_ROLL',
                playerId: PLAYER,
                currentLevel: 1.0,
                outcomeSlider: 0.0,
                totalTicks: 15
            });
            commandLog.record(currentTick, { type: 'START_TRAINING', sessionId: trainingSession.id });

            for (let i = 0; i < 15; i++) {
                trainingManager.tick(currentTick);
                currentTick++;
            }
            expect(trainingSession.status).toBe(TrainingStatus.COMPLETED);

            // === R: Recruit / P: Production ===
            const prodJob = productionManager.startProduction(
                'factory-1', blueprint.id, PLAYER, { totalTicks: 10 }
            );
            commandLog.record(currentTick, { type: 'START_PRODUCTION', jobId: prodJob.id });

            const produced = [];
            for (let i = 0; i < 10; i++) {
                const done = productionManager.tick(currentTick);
                produced.push(...done);
                currentTick++;
            }

            expect(produced.length).toBe(1);
            expect(produced[0].blueprintId).toBe(blueprint.id);
            expect(produced[0].status).toBe(ProductionJobStatus.COMPLETED);

            // === Economy: Setup resource deposit ===
            const deposit = depositRegistry.addDeposit({
                position: { x: 5, y: 0, z: 0 },
                amount: 1000
            });
            depositRegistry.discoverDeposit(deposit.id, PLAYER);

            const pile = pileManager.createPile({
                position: { x: 5.1, y: 0, z: 0 },
                amount: 0,
                maxAmount: 500,
                createdAtTick: currentTick
            });

            // Simulate mining
            const mined = depositRegistry.depleteDeposit(deposit.id, 200);
            pileManager.addToPile(pile.id, mined);

            // === Verify final state ===
            expect(goal.status).toBe(GoalStatus.COMPLETED);
            expect(researchJob.status).toBe(ResearchJobStatus.COMPLETED);
            expect(trainingSession.status).toBe(TrainingStatus.COMPLETED);
            expect(produced[0].status).toBe(ProductionJobStatus.COMPLETED);
            expect(deposit.amount).toBe(800);
            expect(pile.amount).toBe(200);

            // Verify command log captured the pipeline
            expect(commandLog.size()).toBe(5);
            expect(commandLog.getMaxTick()).toBe(35); // tick when production started

            // Verify correct total tick count
            expect(currentTick).toBe(45); // 20 research + 15 training + 10 production

            // === Verify all events fired ===
            const eventTypes = events.map(e => e.type);
            expect(eventTypes).toContain(GoalEvents.GOAL_CREATED);
            expect(eventTypes).toContain(GoalEvents.GOAL_COMPLETED);
            expect(eventTypes).toContain(ResearchEvents.RESEARCH_STARTED);
            expect(eventTypes).toContain(ResearchEvents.RESEARCH_COMPLETED);
            expect(eventTypes).toContain(DesignEvents.BLUEPRINT_CREATED);
            expect(eventTypes).toContain(TrainingEvents.TRAINING_STARTED);
            expect(eventTypes).toContain(TrainingEvents.TRAINING_COMPLETED);
            expect(eventTypes).toContain(ProductionEvents.PRODUCTION_STARTED);
            expect(eventTypes).toContain(ProductionEvents.PRODUCTION_COMPLETED);
        });
    });

    describe('Cross-system serialization roundtrip', () => {
        it('serializes all systems and deserializes to equivalent state', () => {
            // Build up state across all systems
            const goal = goalManager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 5,
                playerId: 'p1',
                targetFeatureId: 'MATERA_MINING',
                currentTick: 0
            });

            researchManager.startJob({
                type: ResearchJobType.EXTEND,
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                researcherId: 'r1',
                totalTicks: 50
            });
            // Advance partially
            for (let t = 0; t < 25; t++) {
                researchManager.tick(t);
            }

            trainingManager.startTraining({
                unitId: 'u1',
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                totalTicks: 100
            });

            designManager.createBlueprint('p1', {
                name: 'Miner',
                allocations: { MATERA_MINING: 0.50, MOVE_ROLL: 0.50 }
            });

            productionManager.startProduction('fac-1', 'bp-1', 'p1', { totalTicks: 20 });

            depositRegistry.addDeposit({
                position: { x: 3, y: 0, z: 0 },
                amount: 750
            });

            pileManager.createPile({
                position: { x: 3, y: 0.1, z: 0 },
                amount: 25,
                maxAmount: 300
            });

            commandLog.record(0, { type: 'TEST', data: 'hello' });
            commandLog.record(10, { type: 'TEST2' });

            // Serialize all
            const goalsSer = goalManager.serialize();
            const researchSer = researchManager.serialize();
            const trainingSer = trainingManager.serialize();
            const blueprintsSer = designManager.serialize();
            const productionSer = productionManager.serialize();
            const depositsSer = depositRegistry.serialize();
            const pilesSer = pileManager.serialize();
            const replaySer = commandLog.serialize();

            // Deserialize into fresh instances
            const freshEventBus = new EventBus();
            const goalMgr2 = GoalManager.deserialize(goalsSer, freshEventBus);
            const resMgr2 = ResearchManager.deserialize(researchSer, freshEventBus);
            const trainMgr2 = TrainingManager.deserialize(trainingSer, freshEventBus);
            const desMgr2 = DesignManager.deserialize(blueprintsSer, freshEventBus);
            const prodMgr2 = ProductionManager.deserialize(productionSer, freshEventBus);
            const depReg2 = DepositRegistry.deserialize(depositsSer);
            const pileMgr2 = PileManager.deserialize(pilesSer);
            const cmdLog2 = CommandLog.deserialize(replaySer);

            // Verify deserialized state matches
            const activeGoals = goalMgr2.getActiveGoals('p1');
            expect(activeGoals.length).toBe(1);
            expect(activeGoals[0].targetFeatureId).toBe('MATERA_MINING');

            const activeJobs = resMgr2.getActiveJobs('p1');
            expect(activeJobs.length).toBe(1);
            expect(activeJobs[0].progress).toBe(25);
            expect(activeJobs[0].totalTicks).toBe(50);

            const activeSessions = trainMgr2.getActiveSessions('p1');
            expect(activeSessions.length).toBe(1);

            const playerBps = desMgr2.getPlayerBlueprints('p1');
            expect(playerBps.length).toBe(1);
            expect(playerBps[0].name).toBe('Miner');

            const prodJobs = prodMgr2.getActiveJobs('p1');
            expect(prodJobs.length).toBe(1);

            expect(depReg2.size).toBe(1);
            expect(pileMgr2.size).toBe(1);
            expect(cmdLog2.size()).toBe(2);
            expect(cmdLog2.getMaxTick()).toBe(10);

            // Verify deserialized research can continue ticking
            for (let t = 25; t < 50; t++) {
                resMgr2.tick(t);
            }
            expect(resMgr2.getActiveJobs('p1').length).toBe(0); // completed
        });
    });

    describe('Cancellation flows', () => {
        it('cancelling research also allows goal re-creation', () => {
            const goal = goalManager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'WPN_SHOOT',
                currentTick: 0
            });

            const job = researchManager.startJob({
                type: ResearchJobType.INVENT,
                featureId: 'WPN_SHOOT',
                playerId: 'p1',
                researcherId: 'r1',
                totalTicks: 50
            });

            // Advance partially
            for (let t = 0; t < 10; t++) {
                researchManager.tick(t);
            }

            // Cancel research
            expect(researchManager.cancelJob(job.id)).toBe(true);
            expect(job.status).toBe(ResearchJobStatus.CANCELLED);

            // Cancel goal
            expect(goalManager.cancelGoal(goal.id)).toBe(true);
            expect(goal.status).toBe(GoalStatus.CANCELLED);

            // Can re-create goal (cancelled goals don't block dedup)
            const newGoal = goalManager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'WPN_SHOOT',
                currentTick: 11
            });
            expect(newGoal).not.toBeNull();
        });

        it('cancelling production activates next in queue', () => {
            const job1 = productionManager.startProduction('fac-1', 'bp-A', 'p1', { totalTicks: 20 });
            const job2 = productionManager.startProduction('fac-1', 'bp-B', 'p1', { totalTicks: 10 });

            expect(job1.status).toBe(ProductionJobStatus.ACTIVE);
            expect(job2.status).toBe(ProductionJobStatus.QUEUED);

            productionManager.cancelProduction(job1.id);
            expect(job1.status).toBe(ProductionJobStatus.CANCELLED);
            expect(job2.status).toBe(ProductionJobStatus.ACTIVE);
        });
    });
});
