import { describe, it, expect, beforeEach } from 'vitest';
import { DesignManager, DesignEvents } from '../DesignManager.js';
import { EventBus } from '../../runtime/EventBus.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';
import { resetGlobalRNG } from '../../runtime/SeededRNG.js';

beforeEach(() => {
    resetEntityIdCounter();
    resetGlobalRNG();
});

function createManager() {
    const eventBus = new EventBus();
    const manager = new DesignManager(eventBus);
    return { manager, eventBus };
}

const VALID_ALLOCS = {
    MOVE_ROLL: 0.50,
    OPTICAL_VISION: 0.50
};

describe('DesignManager', () => {
    describe('validateBlueprint', () => {
        it('passes valid allocations', () => {
            const { manager } = createManager();
            const result = manager.validateBlueprint({ allocations: VALID_ALLOCS });

            expect(result.valid).toBe(true);
            expect(result.errors).toEqual([]);
        });

        it('fails when sum is not 100%', () => {
            const { manager } = createManager();
            const result = manager.validateBlueprint({
                allocations: { MOVE_ROLL: 0.30, OPTICAL_VISION: 0.30 }
            });

            expect(result.valid).toBe(false);
            expect(result.errors.some(e => e.includes('100%'))).toBe(true);
        });

        it('fails when sum exceeds 100%', () => {
            const { manager } = createManager();
            const result = manager.validateBlueprint({
                allocations: { MOVE_ROLL: 0.60, OPTICAL_VISION: 0.60 }
            });

            expect(result.valid).toBe(false);
        });

        it('fails when feature allocation is below minimum 25%', () => {
            const { manager } = createManager();
            const result = manager.validateBlueprint({
                allocations: { MOVE_ROLL: 0.10, OPTICAL_VISION: 0.90 }
            });

            expect(result.valid).toBe(false);
            expect(result.errors.some(e => e.includes('MOVE_ROLL'))).toBe(true);
            expect(result.errors.some(e => e.includes('25%'))).toBe(true);
        });

        it('fails with no allocations', () => {
            const { manager } = createManager();
            const result = manager.validateBlueprint({});

            expect(result.valid).toBe(false);
        });

        it('fails with empty allocations object', () => {
            const { manager } = createManager();
            const result = manager.validateBlueprint({ allocations: {} });

            expect(result.valid).toBe(false);
            expect(result.errors.some(e => e.includes('At least one'))).toBe(true);
        });

        it('tolerates small floating point error in sum', () => {
            const { manager } = createManager();
            // 0.33 + 0.33 + 0.34 = 1.0 (exact)
            const result = manager.validateBlueprint({
                allocations: { MOVE_ROLL: 0.33, OPTICAL_VISION: 0.33, WPN_SHOOT: 0.34 }
            });

            expect(result.valid).toBe(true);
        });

        it('validates 4-feature even split', () => {
            const { manager } = createManager();
            const result = manager.validateBlueprint({
                allocations: {
                    MOVE_ROLL: 0.25,
                    OPTICAL_VISION: 0.25,
                    WPN_SHOOT: 0.25,
                    SHIELD_PASSIVE: 0.25
                }
            });

            expect(result.valid).toBe(true);
        });
    });

    describe('createBlueprint', () => {
        it('creates a valid blueprint', () => {
            const { manager } = createManager();
            const { blueprint, errors } = manager.createBlueprint('player-1', {
                name: 'Scout',
                allocations: VALID_ALLOCS
            });

            expect(errors).toEqual([]);
            expect(blueprint).not.toBeNull();
            expect(blueprint.name).toBe('Scout');
            expect(blueprint.ownerId).toBe('player-1');
            expect(blueprint.allocations.MOVE_ROLL).toBe(0.50);
            expect(manager.size).toBe(1);
        });

        it('rejects invalid allocations', () => {
            const { manager } = createManager();
            const { blueprint, errors } = manager.createBlueprint('player-1', {
                name: 'Bad',
                allocations: { MOVE_ROLL: 0.10 }
            });

            expect(blueprint).toBeNull();
            expect(errors.length).toBeGreaterThan(0);
            expect(manager.size).toBe(0);
        });

        it('emits BLUEPRINT_CREATED event', () => {
            const { manager, eventBus } = createManager();
            const events = [];
            eventBus.on(DesignEvents.BLUEPRINT_CREATED, (data) => events.push(data));

            manager.createBlueprint('player-1', {
                name: 'Scout',
                allocations: VALID_ALLOCS
            });

            expect(events.length).toBe(1);
            expect(events[0].playerId).toBe('player-1');
            expect(events[0].blueprint.name).toBe('Scout');
        });

        it('accepts designPct and metadata', () => {
            const { manager } = createManager();
            const { blueprint } = manager.createBlueprint('player-1', {
                name: 'Heavy',
                designPct: 200,
                allocations: VALID_ALLOCS,
                metadata: { tier: 2 }
            });

            expect(blueprint.designPct).toBe(200);
            expect(blueprint.metadata.tier).toBe(2);
        });
    });

    describe('updateBlueprint', () => {
        it('updates name', () => {
            const { manager } = createManager();
            const { blueprint } = manager.createBlueprint('player-1', {
                name: 'Scout',
                allocations: VALID_ALLOCS
            });

            const { blueprint: updated } = manager.updateBlueprint(blueprint.id, { name: 'Ranger' });

            expect(updated.name).toBe('Ranger');
        });

        it('updates allocations with validation', () => {
            const { manager } = createManager();
            const { blueprint } = manager.createBlueprint('player-1', {
                name: 'Scout',
                allocations: VALID_ALLOCS
            });

            const { blueprint: updated, errors } = manager.updateBlueprint(blueprint.id, {
                allocations: { MOVE_ROLL: 0.25, OPTICAL_VISION: 0.25, WPN_SHOOT: 0.25, SHIELD_PASSIVE: 0.25 }
            });

            expect(errors).toEqual([]);
            expect(updated.allocations.WPN_SHOOT).toBe(0.25);
        });

        it('rejects invalid allocation update', () => {
            const { manager } = createManager();
            const { blueprint } = manager.createBlueprint('player-1', {
                name: 'Scout',
                allocations: VALID_ALLOCS
            });

            const { blueprint: result, errors } = manager.updateBlueprint(blueprint.id, {
                allocations: { MOVE_ROLL: 0.10 }
            });

            expect(result).toBeNull();
            expect(errors.length).toBeGreaterThan(0);
            // Original should be unchanged
            expect(manager.getBlueprint(blueprint.id).allocations.MOVE_ROLL).toBe(0.50);
        });

        it('emits BLUEPRINT_UPDATED event', () => {
            const { manager, eventBus } = createManager();
            const events = [];
            eventBus.on(DesignEvents.BLUEPRINT_UPDATED, (data) => events.push(data));

            const { blueprint } = manager.createBlueprint('player-1', {
                name: 'Scout',
                allocations: VALID_ALLOCS
            });
            manager.updateBlueprint(blueprint.id, { name: 'Ranger' });

            expect(events.length).toBe(1);
        });

        it('returns error for unknown blueprint', () => {
            const { manager } = createManager();
            const { errors } = manager.updateBlueprint('nonexistent', { name: 'X' });

            expect(errors.some(e => e.includes('not found'))).toBe(true);
        });
    });

    describe('deleteBlueprint', () => {
        it('removes a blueprint', () => {
            const { manager } = createManager();
            const { blueprint } = manager.createBlueprint('player-1', {
                name: 'Scout',
                allocations: VALID_ALLOCS
            });

            const result = manager.deleteBlueprint(blueprint.id);

            expect(result).toBe(true);
            expect(manager.size).toBe(0);
            expect(manager.getBlueprint(blueprint.id)).toBeUndefined();
        });

        it('returns false for unknown blueprint', () => {
            const { manager } = createManager();
            expect(manager.deleteBlueprint('nonexistent')).toBe(false);
        });

        it('emits BLUEPRINT_DELETED event', () => {
            const { manager, eventBus } = createManager();
            const events = [];
            eventBus.on(DesignEvents.BLUEPRINT_DELETED, (data) => events.push(data));

            const { blueprint } = manager.createBlueprint('player-1', {
                name: 'Scout',
                allocations: VALID_ALLOCS
            });
            manager.deleteBlueprint(blueprint.id);

            expect(events.length).toBe(1);
            expect(events[0].playerId).toBe('player-1');
        });
    });

    describe('per-player isolation', () => {
        it('getPlayerBlueprints returns only that player blueprints', () => {
            const { manager } = createManager();
            manager.createBlueprint('player-1', { name: 'A', allocations: VALID_ALLOCS });
            manager.createBlueprint('player-1', { name: 'B', allocations: VALID_ALLOCS });
            manager.createBlueprint('player-2', { name: 'C', allocations: VALID_ALLOCS });

            const p1 = manager.getPlayerBlueprints('player-1');
            const p2 = manager.getPlayerBlueprints('player-2');

            expect(p1.length).toBe(2);
            expect(p2.length).toBe(1);
            expect(p1.every(bp => bp.ownerId === 'player-1')).toBe(true);
            expect(p2[0].name).toBe('C');
        });

        it('returns empty array for player with no blueprints', () => {
            const { manager } = createManager();
            expect(manager.getPlayerBlueprints('nobody')).toEqual([]);
        });
    });

    describe('serialization roundtrip', () => {
        it('serializes and deserializes correctly', () => {
            const { manager, eventBus } = createManager();
            manager.createBlueprint('player-1', { name: 'Scout', designPct: 60, allocations: VALID_ALLOCS });
            manager.createBlueprint('player-2', { name: 'Tank', allocations: { SHIELD_PASSIVE: 0.50, WPN_SHOOT: 0.50 } });

            const serialized = manager.serialize();
            const json = JSON.stringify(serialized);
            const parsed = JSON.parse(json);
            const restored = DesignManager.deserialize(parsed, eventBus);

            expect(restored.size).toBe(2);
            const p1 = restored.getPlayerBlueprints('player-1');
            expect(p1.length).toBe(1);
            expect(p1[0].name).toBe('Scout');
            expect(p1[0].designPct).toBe(60);
            expect(p1[0].allocations.MOVE_ROLL).toBe(0.50);
        });
    });
});
