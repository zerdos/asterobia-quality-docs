import { describe, it, expect, beforeEach } from 'vitest';
import { DepositRegistry } from '../DepositRegistry.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('DepositRegistry', () => {
    let registry;

    beforeEach(() => {
        registry = new DepositRegistry();
    });

    describe('addDeposit / getDeposit', () => {
        it('creates a deposit with auto-generated ID', () => {
            const d = registry.addDeposit({
                position: { x: 10, y: 0, z: 20 },
                amount: 500
            });

            expect(d.id).toMatch(/^deposit-/);
            expect(d.amount).toBe(500);
            expect(d.maxAmount).toBe(500);
            expect(d.resourceType).toBe('MATERA');
            expect(d.discoveredBy).toBeInstanceOf(Set);
            expect(d.discoveredBy.size).toBe(0);
        });

        it('accepts a custom ID', () => {
            const d = registry.addDeposit({
                id: 'custom-1',
                position: { x: 0, y: 0, z: 0 },
                amount: 100
            });
            expect(d.id).toBe('custom-1');
            expect(registry.getDeposit('custom-1')).toBe(d);
        });

        it('accepts custom resourceType and maxAmount', () => {
            const d = registry.addDeposit({
                position: { x: 0, y: 0, z: 0 },
                resourceType: 'CRYSTAL',
                amount: 50,
                maxAmount: 1000
            });
            expect(d.resourceType).toBe('CRYSTAL');
            expect(d.maxAmount).toBe(1000);
        });

        it('returns undefined for unknown ID', () => {
            expect(registry.getDeposit('nonexistent')).toBeUndefined();
        });

        it('tracks size', () => {
            expect(registry.size).toBe(0);
            registry.addDeposit({ position: { x: 0, y: 0, z: 0 }, amount: 10 });
            expect(registry.size).toBe(1);
            registry.addDeposit({ position: { x: 1, y: 0, z: 0 }, amount: 20 });
            expect(registry.size).toBe(2);
        });
    });

    describe('getDepositsNear', () => {
        it('returns deposits within radius', () => {
            registry.addDeposit({ id: 'a', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            registry.addDeposit({ id: 'b', position: { x: 5, y: 0, z: 0 }, amount: 200 });
            registry.addDeposit({ id: 'c', position: { x: 50, y: 0, z: 0 }, amount: 300 });

            const near = registry.getDepositsNear({ x: 0, y: 0, z: 0 }, 10);
            const ids = near.map(d => d.id);

            expect(ids).toContain('a');
            expect(ids).toContain('b');
            expect(ids).not.toContain('c');
        });

        it('returns empty array when nothing is near', () => {
            registry.addDeposit({ position: { x: 100, y: 0, z: 0 }, amount: 50 });
            const near = registry.getDepositsNear({ x: 0, y: 0, z: 0 }, 5);
            expect(near).toEqual([]);
        });

        it('includes deposits exactly at the boundary', () => {
            registry.addDeposit({ id: 'edge', position: { x: 10, y: 0, z: 0 }, amount: 50 });
            const near = registry.getDepositsNear({ x: 0, y: 0, z: 0 }, 10);
            expect(near.length).toBe(1);
            expect(near[0].id).toBe('edge');
        });
    });

    describe('discoverDeposit', () => {
        it('marks a deposit as discovered by a player', () => {
            const d = registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            const result = registry.discoverDeposit('d1', 'player-1');

            expect(result).toBe(true);
            expect(d.discoveredBy.has('player-1')).toBe(true);
        });

        it('returns false if already discovered', () => {
            registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            registry.discoverDeposit('d1', 'player-1');
            const result = registry.discoverDeposit('d1', 'player-1');

            expect(result).toBe(false);
        });

        it('returns false for unknown deposit', () => {
            expect(registry.discoverDeposit('nonexistent', 'player-1')).toBe(false);
        });

        it('tracks multiple discoverers', () => {
            const d = registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            registry.discoverDeposit('d1', 'player-1');
            registry.discoverDeposit('d1', 'player-2');

            expect(d.discoveredBy.size).toBe(2);
            expect(d.discoveredBy.has('player-1')).toBe(true);
            expect(d.discoveredBy.has('player-2')).toBe(true);
        });
    });

    describe('depleteDeposit', () => {
        it('removes resources from a deposit', () => {
            registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            const taken = registry.depleteDeposit('d1', 30);

            expect(taken).toBe(30);
            expect(registry.getDeposit('d1').amount).toBe(70);
        });

        it('clamps to available amount', () => {
            registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 10 });
            const taken = registry.depleteDeposit('d1', 50);

            expect(taken).toBe(10);
            expect(registry.getDeposit('d1').amount).toBe(0);
        });

        it('returns 0 for exhausted deposit', () => {
            registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 0 });
            expect(registry.depleteDeposit('d1', 10)).toBe(0);
        });

        it('returns 0 for unknown deposit', () => {
            expect(registry.depleteDeposit('nonexistent', 10)).toBe(0);
        });

        it('fully depletes to zero', () => {
            registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 50 });
            registry.depleteDeposit('d1', 50);
            expect(registry.getDeposit('d1').amount).toBe(0);
        });
    });

    describe('getAllDiscoveredBy', () => {
        it('returns only deposits discovered by the player', () => {
            registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            registry.addDeposit({ id: 'd2', position: { x: 10, y: 0, z: 0 }, amount: 200 });
            registry.addDeposit({ id: 'd3', position: { x: 20, y: 0, z: 0 }, amount: 300 });

            registry.discoverDeposit('d1', 'player-1');
            registry.discoverDeposit('d3', 'player-1');
            registry.discoverDeposit('d2', 'player-2');

            const p1 = registry.getAllDiscoveredBy('player-1');
            const ids = p1.map(d => d.id);

            expect(ids).toContain('d1');
            expect(ids).toContain('d3');
            expect(ids).not.toContain('d2');
        });

        it('returns empty for player with no discoveries', () => {
            registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            expect(registry.getAllDiscoveredBy('unknown-player')).toEqual([]);
        });
    });

    describe('serialization roundtrip', () => {
        it('serializes and deserializes correctly', () => {
            registry.addDeposit({ id: 'd1', position: { x: 1, y: 2, z: 3 }, resourceType: 'MATERA', amount: 80, maxAmount: 200 });
            registry.addDeposit({ id: 'd2', position: { x: 10, y: 20, z: 30 }, resourceType: 'CRYSTAL', amount: 50, maxAmount: 50 });
            registry.discoverDeposit('d1', 'player-1');
            registry.discoverDeposit('d1', 'player-2');
            registry.depleteDeposit('d2', 10);

            const serialized = registry.serialize();
            const json = JSON.stringify(serialized);
            const parsed = JSON.parse(json);
            const restored = DepositRegistry.deserialize(parsed);

            expect(restored.size).toBe(2);

            const rd1 = restored.getDeposit('d1');
            expect(rd1.position).toEqual({ x: 1, y: 2, z: 3 });
            expect(rd1.resourceType).toBe('MATERA');
            expect(rd1.amount).toBe(80);
            expect(rd1.maxAmount).toBe(200);
            expect(rd1.discoveredBy.has('player-1')).toBe(true);
            expect(rd1.discoveredBy.has('player-2')).toBe(true);
            expect(rd1.discoveredBy.size).toBe(2);

            const rd2 = restored.getDeposit('d2');
            expect(rd2.amount).toBe(40);
            expect(rd2.resourceType).toBe('CRYSTAL');
        });

        it('serialized output has no Set objects (JSON-safe)', () => {
            registry.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 10 });
            registry.discoverDeposit('d1', 'p1');

            const serialized = registry.serialize();
            expect(Array.isArray(serialized[0].discoveredBy)).toBe(true);
        });
    });
});
