import { describe, it, expect, beforeEach } from 'vitest';
import { GoalManager, GoalStatus, GoalEvents } from '../GoalManager.js';
import { EventBus } from '../../runtime/EventBus.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

let eventBus;
let manager;

beforeEach(() => {
    resetEntityIdCounter();
    eventBus = new EventBus();
    manager = new GoalManager(eventBus);
});

describe('GoalManager', () => {
    describe('createGoal', () => {
        it('creates a goal with deterministic ID', () => {
            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });

            expect(goal).not.toBeNull();
            expect(goal.id).toBe(1);
            expect(goal.type).toBe('UNLOCK_FEATURE');
            expect(goal.priority).toBe(10);
            expect(goal.playerId).toBe('p1');
            expect(goal.targetFeatureId).toBe('SUBSURFACE_SCAN');
            expect(goal.status).toBe(GoalStatus.ACTIVE);
            expect(goal.createdAtTick).toBe(0);
            expect(goal.cooldownTicks).toBe(600);
        });

        it('assigns sequential IDs', () => {
            const g1 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 5,
                playerId: 'p1',
                targetFeatureId: 'MATERA_MINING',
                currentTick: 0
            });
            const g2 = manager.createGoal({
                type: 'EXTEND_FEATURE',
                priority: 3,
                playerId: 'p1',
                targetFeatureId: 'OPTICAL_VISION',
                currentTick: 0
            });

            expect(g1.id).toBe(1);
            expect(g2.id).toBe(2);
        });

        it('emits GOAL_CREATED event', () => {
            let emitted = null;
            eventBus.on(GoalEvents.GOAL_CREATED, (payload) => { emitted = payload; });

            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });

            expect(emitted).not.toBeNull();
            expect(emitted.goal.id).toBe(goal.id);
        });

        it('accepts custom cooldownTicks', () => {
            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0,
                cooldownTicks: 100
            });

            expect(goal.cooldownTicks).toBe(100);
        });
    });

    describe('deduplication', () => {
        it('skips duplicate same type+target within cooldown', () => {
            const g1 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            const g2 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 300
            });

            expect(g1).not.toBeNull();
            expect(g2).toBeNull();
        });

        it('allows same type+target after cooldown expires', () => {
            manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0,
                cooldownTicks: 600
            });
            const g2 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 600
            });

            expect(g2).not.toBeNull();
        });

        it('allows same type with different target', () => {
            const g1 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            const g2 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'MATERA_MINING',
                currentTick: 0
            });

            expect(g1).not.toBeNull();
            expect(g2).not.toBeNull();
        });

        it('allows same type+target for different players', () => {
            const g1 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            const g2 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p2',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });

            expect(g1).not.toBeNull();
            expect(g2).not.toBeNull();
        });

        it('does not dedup against completed goals', () => {
            const g1 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            manager.completeGoal(g1.id);

            const g2 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 10
            });

            expect(g2).not.toBeNull();
        });
    });

    describe('getGoal / getActiveGoals', () => {
        it('getGoal returns goal by ID', () => {
            const created = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });

            const found = manager.getGoal(created.id);
            expect(found).toBeDefined();
            expect(found.id).toBe(created.id);
        });

        it('getGoal returns undefined for missing ID', () => {
            expect(manager.getGoal(999)).toBeUndefined();
        });

        it('getActiveGoals returns only active goals for player', () => {
            manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            manager.createGoal({
                type: 'EXTEND_FEATURE',
                priority: 5,
                playerId: 'p1',
                targetFeatureId: 'OPTICAL_VISION',
                currentTick: 0
            });
            manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p2',
                targetFeatureId: 'MATERA_MINING',
                currentTick: 0
            });

            const p1Goals = manager.getActiveGoals('p1');
            expect(p1Goals.length).toBe(2);
            expect(p1Goals.every(g => g.playerId === 'p1')).toBe(true);
        });
    });

    describe('completeGoal', () => {
        it('marks goal as COMPLETED', () => {
            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });

            const result = manager.completeGoal(goal.id);
            expect(result).toBe(true);
            expect(manager.getGoal(goal.id).status).toBe(GoalStatus.COMPLETED);
        });

        it('emits GOAL_COMPLETED event', () => {
            let emitted = null;
            eventBus.on(GoalEvents.GOAL_COMPLETED, (payload) => { emitted = payload; });

            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            manager.completeGoal(goal.id);

            expect(emitted).not.toBeNull();
            expect(emitted.goal.status).toBe(GoalStatus.COMPLETED);
        });

        it('returns false for non-active goal', () => {
            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            manager.completeGoal(goal.id);

            expect(manager.completeGoal(goal.id)).toBe(false);
        });

        it('returns false for unknown ID', () => {
            expect(manager.completeGoal(999)).toBe(false);
        });
    });

    describe('cancelGoal', () => {
        it('marks goal as CANCELLED', () => {
            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });

            const result = manager.cancelGoal(goal.id);
            expect(result).toBe(true);
            expect(manager.getGoal(goal.id).status).toBe(GoalStatus.CANCELLED);
        });

        it('emits GOAL_CANCELLED event', () => {
            let emitted = null;
            eventBus.on(GoalEvents.GOAL_CANCELLED, (payload) => { emitted = payload; });

            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            manager.cancelGoal(goal.id);

            expect(emitted).not.toBeNull();
            expect(emitted.goal.status).toBe(GoalStatus.CANCELLED);
        });

        it('cancelled goal excluded from getActiveGoals', () => {
            const goal = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            manager.cancelGoal(goal.id);

            expect(manager.getActiveGoals('p1').length).toBe(0);
        });
    });

    describe('serialize / deserialize', () => {
        it('round-trips all goals', () => {
            manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            manager.createGoal({
                type: 'EXTEND_FEATURE',
                priority: 5,
                playerId: 'p1',
                targetFeatureId: 'OPTICAL_VISION',
                currentTick: 50
            });

            const data = manager.serialize();
            const restored = GoalManager.deserialize(data, eventBus);

            expect(restored.getActiveGoals('p1').length).toBe(2);
            expect(restored.getGoal(1).type).toBe('UNLOCK_FEATURE');
            expect(restored.getGoal(2).type).toBe('EXTEND_FEATURE');
        });

        it('preserves completed/cancelled status', () => {
            const g1 = manager.createGoal({
                type: 'UNLOCK_FEATURE',
                priority: 10,
                playerId: 'p1',
                targetFeatureId: 'SUBSURFACE_SCAN',
                currentTick: 0
            });
            manager.completeGoal(g1.id);

            const data = manager.serialize();
            const restored = GoalManager.deserialize(data, eventBus);

            expect(restored.getGoal(g1.id).status).toBe(GoalStatus.COMPLETED);
            expect(restored.getActiveGoals('p1').length).toBe(0);
        });
    });
});
