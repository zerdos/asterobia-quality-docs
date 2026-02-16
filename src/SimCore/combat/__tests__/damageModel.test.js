import { describe, it, expect, beforeEach } from 'vitest';
import { calculateDamage, applyDamage } from '../DamageModel.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('DamageModel', () => {
    describe('calculateDamage', () => {
        it('returns shot stat as base damage', () => {
            const damage = calculateDamage({ shot: 25 });
            expect(damage).toBe(25);
        });

        it('returns 0 for zero shot stat', () => {
            expect(calculateDamage({ shot: 0 })).toBe(0);
        });

        it('returns 0 for missing shot stat', () => {
            expect(calculateDamage({})).toBe(0);
        });

        it('returns 0 for null stats', () => {
            expect(calculateDamage(null)).toBe(0);
        });

        it('handles fractional damage', () => {
            expect(calculateDamage({ shot: 12.5 })).toBe(12.5);
        });
    });

    describe('applyDamage', () => {
        it('reduces health by damage amount', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.health = 100;
            unit.shieldLevel = 0;

            const result = applyDamage(unit, 30);

            expect(result.damage).toBe(30);
            expect(result.killed).toBe(false);
            expect(unit.health).toBe(70);
        });

        it('kills unit when damage exceeds health', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.health = 20;
            unit.shieldLevel = 0;

            const result = applyDamage(unit, 50);

            expect(result.killed).toBe(true);
            expect(unit.health).toBe(0);
            expect(unit.disabled).toBe(true);
        });

        it('kills unit when damage equals health exactly', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.health = 40;
            unit.shieldLevel = 0;

            const result = applyDamage(unit, 40);

            expect(result.killed).toBe(true);
            expect(unit.health).toBe(0);
        });

        describe('shield absorption', () => {
            it('shield absorbs damage first', () => {
                const unit = new UnitModel({ id: 'u1' });
                unit.health = 100;
                unit.shieldLevel = 30;

                const result = applyDamage(unit, 20);

                expect(result.damage).toBe(20);
                expect(result.killed).toBe(false);
                expect(unit.shieldLevel).toBe(10);
                expect(unit.health).toBe(100);
            });

            it('excess damage passes through shield to health', () => {
                const unit = new UnitModel({ id: 'u1' });
                unit.health = 100;
                unit.shieldLevel = 10;

                const result = applyDamage(unit, 30);

                expect(result.damage).toBe(30);
                expect(result.killed).toBe(false);
                expect(unit.shieldLevel).toBe(0);
                expect(unit.health).toBe(80);
            });

            it('can kill through shield', () => {
                const unit = new UnitModel({ id: 'u1' });
                unit.health = 20;
                unit.shieldLevel = 10;

                const result = applyDamage(unit, 50);

                expect(result.killed).toBe(true);
                expect(unit.shieldLevel).toBe(0);
                expect(unit.health).toBe(0);
            });
        });

        describe('edge cases', () => {
            it('returns zero damage for zero amount', () => {
                const unit = new UnitModel({ id: 'u1' });
                unit.health = 100;

                const result = applyDamage(unit, 0);

                expect(result.damage).toBe(0);
                expect(result.killed).toBe(false);
                expect(unit.health).toBe(100);
            });

            it('returns zero damage for negative amount', () => {
                const unit = new UnitModel({ id: 'u1' });
                unit.health = 100;

                const result = applyDamage(unit, -10);

                expect(result.damage).toBe(0);
                expect(result.killed).toBe(false);
                expect(unit.health).toBe(100);
            });

            it('health does not go below zero (overkill clamped)', () => {
                const unit = new UnitModel({ id: 'u1' });
                unit.health = 10;
                unit.shieldLevel = 0;

                applyDamage(unit, 500);

                expect(unit.health).toBe(0);
            });
        });
    });
});
