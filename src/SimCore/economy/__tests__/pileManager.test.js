import { describe, it, expect, beforeEach } from 'vitest';
import { PileManager } from '../PileManager.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('PileManager', () => {
    let manager;

    beforeEach(() => {
        manager = new PileManager();
    });

    describe('createPile / getPile', () => {
        it('creates a pile with auto-generated ID', () => {
            const p = manager.createPile({
                position: { x: 5, y: 0, z: 10 }
            });

            expect(p.id).toMatch(/^pile-/);
            expect(p.amount).toBe(0);
            expect(p.maxAmount).toBe(100);
            expect(p.resourceType).toBe('MATERA');
            expect(p.createdAtTick).toBe(0);
        });

        it('accepts custom values', () => {
            const p = manager.createPile({
                id: 'pile-custom',
                position: { x: 0, y: 0, z: 0 },
                resourceType: 'CRYSTAL',
                amount: 50,
                maxAmount: 200,
                createdAtTick: 42
            });

            expect(p.id).toBe('pile-custom');
            expect(p.resourceType).toBe('CRYSTAL');
            expect(p.amount).toBe(50);
            expect(p.maxAmount).toBe(200);
            expect(p.createdAtTick).toBe(42);
        });

        it('returns undefined for unknown ID', () => {
            expect(manager.getPile('nonexistent')).toBeUndefined();
        });

        it('tracks size', () => {
            expect(manager.size).toBe(0);
            manager.createPile({ position: { x: 0, y: 0, z: 0 } });
            expect(manager.size).toBe(1);
        });
    });

    describe('addToPile', () => {
        it('increases pile amount', () => {
            manager.createPile({ id: 'p1', position: { x: 0, y: 0, z: 0 }, amount: 10, maxAmount: 100 });
            const added = manager.addToPile('p1', 30);

            expect(added).toBe(30);
            expect(manager.getPile('p1').amount).toBe(40);
        });

        it('clamps to maxAmount (overflow protection)', () => {
            manager.createPile({ id: 'p1', position: { x: 0, y: 0, z: 0 }, amount: 90, maxAmount: 100 });
            const added = manager.addToPile('p1', 50);

            expect(added).toBe(10);
            expect(manager.getPile('p1').amount).toBe(100);
        });

        it('returns 0 when pile is full', () => {
            manager.createPile({ id: 'p1', position: { x: 0, y: 0, z: 0 }, amount: 100, maxAmount: 100 });
            expect(manager.addToPile('p1', 10)).toBe(0);
        });

        it('returns 0 for unknown pile', () => {
            expect(manager.addToPile('nonexistent', 10)).toBe(0);
        });
    });

    describe('removeFromPile', () => {
        it('decreases pile amount', () => {
            manager.createPile({ id: 'p1', position: { x: 0, y: 0, z: 0 }, amount: 50 });
            const removed = manager.removeFromPile('p1', 20);

            expect(removed).toBe(20);
            expect(manager.getPile('p1').amount).toBe(30);
        });

        it('clamps to available amount', () => {
            manager.createPile({ id: 'p1', position: { x: 0, y: 0, z: 0 }, amount: 10 });
            const removed = manager.removeFromPile('p1', 50);

            expect(removed).toBe(10);
            expect(manager.getPile('p1').amount).toBe(0);
        });

        it('returns 0 for empty pile', () => {
            manager.createPile({ id: 'p1', position: { x: 0, y: 0, z: 0 }, amount: 0 });
            expect(manager.removeFromPile('p1', 10)).toBe(0);
        });

        it('returns 0 for unknown pile', () => {
            expect(manager.removeFromPile('nonexistent', 10)).toBe(0);
        });
    });

    describe('getPilesNear', () => {
        it('returns piles within radius', () => {
            manager.createPile({ id: 'near', position: { x: 3, y: 0, z: 4 }, amount: 10 });
            manager.createPile({ id: 'far', position: { x: 100, y: 0, z: 0 }, amount: 20 });

            const near = manager.getPilesNear({ x: 0, y: 0, z: 0 }, 10);
            const ids = near.map(p => p.id);

            expect(ids).toContain('near');
            expect(ids).not.toContain('far');
        });

        it('returns empty when nothing is near', () => {
            manager.createPile({ position: { x: 100, y: 100, z: 100 }, amount: 10 });
            expect(manager.getPilesNear({ x: 0, y: 0, z: 0 }, 1)).toEqual([]);
        });
    });

    describe('removePile', () => {
        it('removes a pile entirely', () => {
            manager.createPile({ id: 'p1', position: { x: 0, y: 0, z: 0 } });
            expect(manager.size).toBe(1);

            const removed = manager.removePile('p1');
            expect(removed).toBe(true);
            expect(manager.size).toBe(0);
            expect(manager.getPile('p1')).toBeUndefined();
        });

        it('returns false for unknown pile', () => {
            expect(manager.removePile('nonexistent')).toBe(false);
        });
    });

    describe('serialization roundtrip', () => {
        it('serializes and deserializes correctly', () => {
            manager.createPile({ id: 'p1', position: { x: 1, y: 2, z: 3 }, resourceType: 'MATERA', amount: 40, maxAmount: 80, createdAtTick: 10 });
            manager.createPile({ id: 'p2', position: { x: 10, y: 20, z: 30 }, resourceType: 'CRYSTAL', amount: 75, maxAmount: 150, createdAtTick: 25 });
            manager.removeFromPile('p1', 5);

            const serialized = manager.serialize();
            const json = JSON.stringify(serialized);
            const parsed = JSON.parse(json);
            const restored = PileManager.deserialize(parsed);

            expect(restored.size).toBe(2);

            const rp1 = restored.getPile('p1');
            expect(rp1.position).toEqual({ x: 1, y: 2, z: 3 });
            expect(rp1.amount).toBe(35);
            expect(rp1.maxAmount).toBe(80);
            expect(rp1.resourceType).toBe('MATERA');
            expect(rp1.createdAtTick).toBe(10);

            const rp2 = restored.getPile('p2');
            expect(rp2.amount).toBe(75);
            expect(rp2.resourceType).toBe('CRYSTAL');
            expect(rp2.createdAtTick).toBe(25);
        });

        it('serialized output is JSON-safe', () => {
            manager.createPile({ id: 'p1', position: { x: 0, y: 0, z: 0 }, amount: 10 });
            const serialized = manager.serialize();
            const json = JSON.stringify(serialized);
            expect(() => JSON.parse(json)).not.toThrow();
        });
    });
});
