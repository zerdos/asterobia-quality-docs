/**
 * SHIELD_PASSIVE Feature Module Tests
 *
 * Tests shield capacity computation, regeneration per tick,
 * clamping behavior, and integration with UnitModel.takeDamage.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { ShieldPassiveModule, SHIELD_PASSIVE_ID, SHIELD_PASSIVE_LANE } from '../modules/SHIELD_PASSIVE.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

// ---------- Helpers ----------

function makeUnit(overrides = {}) {
    const unit = new UnitModel({ id: overrides.id ?? 'unit-1' });
    unit.maxHealth = overrides.maxHealth ?? 100;
    unit.health = overrides.health ?? unit.maxHealth;
    unit.shieldLevel = overrides.shieldLevel ?? 0;
    unit.effectiveStats = overrides.effectiveStats ?? { SHIELD_PASSIVE: 100 };
    return unit;
}

// ---------- Tests ----------

describe('SHIELD_PASSIVE metadata', () => {
    it('exports correct feature ID', () => {
        expect(SHIELD_PASSIVE_ID).toBe('SHIELD_PASSIVE');
    });

    it('exports correct lane (WEAPON)', () => {
        expect(SHIELD_PASSIVE_LANE).toBe('WEAPON');
    });
});

describe('ShieldPassiveModule constructor', () => {
    it('uses default capacityFactor of 0.5', () => {
        const mod = new ShieldPassiveModule();
        expect(mod.capacityFactor).toBe(0.5);
    });

    it('uses default regenRate of 0.01', () => {
        const mod = new ShieldPassiveModule();
        expect(mod.regenRate).toBe(0.01);
    });

    it('accepts custom capacityFactor', () => {
        const mod = new ShieldPassiveModule({ capacityFactor: 0.75 });
        expect(mod.capacityFactor).toBe(0.75);
    });

    it('accepts custom regenRate', () => {
        const mod = new ShieldPassiveModule({ regenRate: 0.05 });
        expect(mod.regenRate).toBe(0.05);
    });
});

describe('ShieldPassiveModule.computeMaxShield', () => {
    let mod;

    beforeEach(() => {
        mod = new ShieldPassiveModule();
    });

    it('returns 0 for stat=0', () => {
        expect(mod.computeMaxShield(0, 100)).toBe(0);
    });

    it('returns correct value at stat=100 (maxHealth * 0.5)', () => {
        // 100 * (100/100) * 0.5 = 50
        expect(mod.computeMaxShield(100, 100)).toBe(50);
    });

    it('scales linearly with stat', () => {
        const at50 = mod.computeMaxShield(50, 100);
        const at100 = mod.computeMaxShield(100, 100);
        // at50 should be exactly half of at100
        expect(at50).toBeCloseTo(at100 / 2, 10);
    });

    it('scales with maxHealth', () => {
        const health100 = mod.computeMaxShield(100, 100);
        const health200 = mod.computeMaxShield(100, 200);
        expect(health200).toBe(health100 * 2);
    });

    it('works with stat > 100', () => {
        // 100 * (150/100) * 0.5 = 75
        expect(mod.computeMaxShield(150, 100)).toBe(75);
    });

    it('returns 0 for maxHealth=0', () => {
        expect(mod.computeMaxShield(100, 0)).toBe(0);
    });

    it('returns 0 for negative stat', () => {
        expect(mod.computeMaxShield(-10, 100)).toBe(0);
    });

    it('returns 0 for negative maxHealth', () => {
        expect(mod.computeMaxShield(100, -50)).toBe(0);
    });

    it('uses custom capacityFactor', () => {
        const customMod = new ShieldPassiveModule({ capacityFactor: 1.0 });
        // 100 * (100/100) * 1.0 = 100
        expect(customMod.computeMaxShield(100, 100)).toBe(100);
    });
});

describe('ShieldPassiveModule.computeRegen', () => {
    let mod;

    beforeEach(() => {
        mod = new ShieldPassiveModule();
    });

    it('returns 0 for maxShield=0', () => {
        expect(mod.computeRegen(0)).toBe(0);
    });

    it('returns 1% of maxShield by default', () => {
        expect(mod.computeRegen(50)).toBe(0.5);
    });

    it('returns 0 for negative maxShield', () => {
        expect(mod.computeRegen(-10)).toBe(0);
    });

    it('uses custom regenRate', () => {
        const customMod = new ShieldPassiveModule({ regenRate: 0.05 });
        // 50 * 0.05 = 2.5
        expect(customMod.computeRegen(50)).toBe(2.5);
    });
});

describe('ShieldPassiveModule.tick', () => {
    let mod;

    beforeEach(() => {
        mod = new ShieldPassiveModule();
    });

    it('regenerates shield on unit', () => {
        const unit = makeUnit({ shieldLevel: 0 });
        const result = mod.tick(unit);

        expect(unit.shieldLevel).toBeGreaterThan(0);
        expect(result.shieldAfter).toBeGreaterThan(result.shieldBefore);
    });

    it('clamps shield to maxShield', () => {
        // maxShield = 100 * (100/100) * 0.5 = 50
        const unit = makeUnit({ shieldLevel: 49.8 });
        mod.tick(unit);

        expect(unit.shieldLevel).toBeLessThanOrEqual(50);
    });

    it('with unit that has no SHIELD_PASSIVE stat - shield stays 0', () => {
        const unit = makeUnit({ effectiveStats: { MOVE_ROLL: 100 }, shieldLevel: 0 });
        const result = mod.tick(unit);

        expect(unit.shieldLevel).toBe(0);
        expect(result.maxShield).toBe(0);
        expect(result.regen).toBe(0);
    });

    it('with damaged shield regenerates correctly', () => {
        // maxShield = 50, regen = 50 * 0.01 = 0.5
        const unit = makeUnit({ shieldLevel: 20 });
        const result = mod.tick(unit);

        expect(result.shieldBefore).toBe(20);
        expect(result.shieldAfter).toBe(20.5);
        expect(result.regen).toBe(0.5);
    });

    it('with shield above max (stat decreased) clamps down', () => {
        // maxShield = 100 * (50/100) * 0.5 = 25
        const unit = makeUnit({ effectiveStats: { SHIELD_PASSIVE: 50 }, shieldLevel: 40 });
        const result = mod.tick(unit);

        // Shield should be clamped to 25 then regen applied (but already at max)
        expect(result.shieldAfter).toBeLessThanOrEqual(25);
    });

    it('multiple ticks regenerate incrementally', () => {
        const unit = makeUnit({ shieldLevel: 0 });

        mod.tick(unit);
        const afterFirst = unit.shieldLevel;

        mod.tick(unit);
        const afterSecond = unit.shieldLevel;

        expect(afterSecond).toBeGreaterThan(afterFirst);
        expect(afterFirst).toBeGreaterThan(0);
    });

    it('shield reaches max and stops regenerating (no overshoot)', () => {
        // maxShield = 50
        const unit = makeUnit({ shieldLevel: 50 });
        const result = mod.tick(unit);

        expect(unit.shieldLevel).toBe(50);
        expect(result.shieldAfter).toBe(50);
    });

    it('returns correct metadata', () => {
        const unit = makeUnit({ shieldLevel: 10 });
        const result = mod.tick(unit);

        expect(result).toHaveProperty('maxShield');
        expect(result).toHaveProperty('regen');
        expect(result).toHaveProperty('shieldBefore');
        expect(result).toHaveProperty('shieldAfter');
        expect(result.maxShield).toBe(50);
        expect(result.regen).toBe(0.5);
        expect(result.shieldBefore).toBe(10);
        expect(result.shieldAfter).toBe(10.5);
    });

    it('zeroes shield when stat drops to 0', () => {
        const unit = makeUnit({ effectiveStats: { SHIELD_PASSIVE: 0 }, shieldLevel: 30 });
        const result = mod.tick(unit);

        expect(unit.shieldLevel).toBe(0);
        expect(result.shieldAfter).toBe(0);
    });
});

describe('Integration: UnitModel.takeDamage with shield', () => {
    let mod;

    beforeEach(() => {
        mod = new ShieldPassiveModule();
    });

    it('shield absorbs damage before HP', () => {
        const unit = makeUnit({ shieldLevel: 0 });
        // Regen some shield first
        for (let i = 0; i < 20; i++) mod.tick(unit);

        const shieldBefore = unit.shieldLevel;
        expect(shieldBefore).toBeGreaterThan(0);

        const healthBefore = unit.health;
        unit.takeDamage(5);

        // Shield should have been reduced
        expect(unit.shieldLevel).toBeLessThan(shieldBefore);
        // If shield absorbed all, health is unchanged
        if (shieldBefore >= 5) {
            expect(unit.health).toBe(healthBefore);
        }
    });

    it('shield absorbs partial damage, remainder hits HP', () => {
        const unit = makeUnit({ shieldLevel: 10 });
        unit.takeDamage(25);

        // Shield was 10, damage was 25, so 15 hits HP
        expect(unit.shieldLevel).toBe(0);
        expect(unit.health).toBe(85); // 100 - 15
    });

    it('shield fully absorbs small damage', () => {
        const unit = makeUnit({ shieldLevel: 30 });
        unit.takeDamage(10);

        expect(unit.shieldLevel).toBe(20);
        expect(unit.health).toBe(100); // HP untouched
    });

    it('shield depleted then takes HP damage', () => {
        const unit = makeUnit({ shieldLevel: 5 });
        unit.takeDamage(50);

        // Shield was 5, so 45 goes to HP
        expect(unit.shieldLevel).toBe(0);
        expect(unit.health).toBe(55); // 100 - 45
    });
});

describe('Edge cases', () => {
    it('negative stat treated as 0', () => {
        const mod = new ShieldPassiveModule();
        const unit = makeUnit({ effectiveStats: { SHIELD_PASSIVE: -20 }, shieldLevel: 10 });
        const result = mod.tick(unit);

        expect(result.maxShield).toBe(0);
        expect(unit.shieldLevel).toBe(0);
    });

    it('default constructor values are correct', () => {
        const mod = new ShieldPassiveModule();
        expect(mod.capacityFactor).toBe(0.5);
        expect(mod.regenRate).toBe(0.01);
    });
});
