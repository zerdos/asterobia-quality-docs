import { describe, it, expect, beforeEach } from 'vitest';
import { SubsurfaceScanModule, SUBSURFACE_SCAN_ID, SUBSURFACE_SCAN_LANE } from '../modules/SUBSURFACE_SCAN.js';
import { DepositRegistry } from '../../economy/DepositRegistry.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

function makeUnit(playerId, x, y, z) {
    return {
        id: 'scanner-1',
        playerId,
        position: { x, y, z }
    };
}

describe('SUBSURFACE_SCAN metadata', () => {
    it('exports correct ID and lane', () => {
        expect(SUBSURFACE_SCAN_ID).toBe('SUBSURFACE_SCAN');
        expect(SUBSURFACE_SCAN_LANE).toBe('PERCEPTION');
    });
});

describe('SubsurfaceScanModule', () => {
    let mod;
    let registry;

    beforeEach(() => {
        mod = new SubsurfaceScanModule();
        registry = new DepositRegistry();
    });

    describe('initial state', () => {
        it('starts inactive', () => {
            expect(mod.active).toBe(false);
            expect(mod.totalDiscovered).toBe(0);
        });
    });

    describe('activation', () => {
        it('can be toggled on/off', () => {
            mod.setActive(true);
            expect(mod.active).toBe(true);
            mod.setActive(false);
            expect(mod.active).toBe(false);
        });
    });

    describe('scanning', () => {
        it('does nothing when inactive', () => {
            registry.addDeposit({ id: 'd1', position: { x: 5, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit('p1', 0, 0, 0);

            const result = mod.tick(unit, registry, 20);

            expect(result.discovered).toEqual([]);
            expect(registry.getAllDiscoveredBy('p1')).toEqual([]);
        });

        it('discovers deposits within range', () => {
            registry.addDeposit({ id: 'd1', position: { x: 5, y: 0, z: 0 }, amount: 100 });
            registry.addDeposit({ id: 'd2', position: { x: 8, y: 0, z: 0 }, amount: 200 });
            registry.addDeposit({ id: 'd3', position: { x: 50, y: 0, z: 0 }, amount: 300 });
            const unit = makeUnit('p1', 0, 0, 0);

            mod.setActive(true);
            const result = mod.tick(unit, registry, 10);

            expect(result.discovered).toContain('d1');
            expect(result.discovered).toContain('d2');
            expect(result.discovered).not.toContain('d3');
            expect(result.discovered.length).toBe(2);
        });

        it('does not re-discover already known deposits', () => {
            registry.addDeposit({ id: 'd1', position: { x: 5, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit('p1', 0, 0, 0);

            mod.setActive(true);
            const r1 = mod.tick(unit, registry, 10);
            expect(r1.discovered.length).toBe(1);

            const r2 = mod.tick(unit, registry, 10);
            expect(r2.discovered.length).toBe(0);
        });

        it('tracks totalDiscovered across ticks', () => {
            registry.addDeposit({ id: 'd1', position: { x: 5, y: 0, z: 0 }, amount: 100 });
            registry.addDeposit({ id: 'd2', position: { x: 100, y: 0, z: 0 }, amount: 200 });
            const unit = makeUnit('p1', 0, 0, 0);

            mod.setActive(true);
            mod.tick(unit, registry, 10); // discovers d1

            // Move unit near d2
            unit.position.x = 100;
            mod.tick(unit, registry, 10); // discovers d2

            expect(mod.totalDiscovered).toBe(2);
        });

        it('discovers per-player (different players see different)', () => {
            registry.addDeposit({ id: 'd1', position: { x: 5, y: 0, z: 0 }, amount: 100 });
            const unit1 = makeUnit('p1', 0, 0, 0);
            const unit2 = makeUnit('p2', 0, 0, 0);

            mod.setActive(true);
            mod.tick(unit1, registry, 10);

            const mod2 = new SubsurfaceScanModule();
            mod2.setActive(true);
            const r2 = mod2.tick(unit2, registry, 10);

            expect(r2.discovered).toContain('d1');
            expect(registry.getDeposit('d1').discoveredBy.size).toBe(2);
        });

        it('returns empty when no playerId on unit', () => {
            registry.addDeposit({ id: 'd1', position: { x: 5, y: 0, z: 0 }, amount: 100 });
            const unit = { id: 'u1', position: { x: 0, y: 0, z: 0 } };

            mod.setActive(true);
            const result = mod.tick(unit, registry, 10);

            expect(result.discovered).toEqual([]);
        });
    });

    describe('reset', () => {
        it('resets state', () => {
            mod.setActive(true);
            mod.totalDiscovered = 5;

            mod.reset();

            expect(mod.active).toBe(false);
            expect(mod.totalDiscovered).toBe(0);
        });
    });
});
