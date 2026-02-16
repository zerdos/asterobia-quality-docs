import { describe, it, expect } from 'vitest';
import { StatsEngine, DEFAULT_STATS_CONFIG } from '../rules/StatsEngine.js';

describe('StatsEngine v2 (7-multiplier formula)', () => {
    const engine = new StatsEngine();

    describe('Basic formula: Base x Alloc x Spec', () => {
        it('computes MOVE_ROLL for 2-feature scout', () => {
            // Base=10, Alloc=0.5, Spec(2)=1.25 => 6.25
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
                featureCount: 2
            });
            expect(result).toBeCloseTo(6.25);
        });

        it('computes OPTICAL_VISION for 2-feature scout', () => {
            // Base=100, Alloc=0.5, Spec(2)=1.25 => 62.5
            const result = engine.computeEffectiveStat('OPTICAL_VISION', {
                typeAllocation: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
                featureCount: 2
            });
            expect(result).toBeCloseTo(62.5);
        });

        it('specialist bonus (1 feature) is 1.50', () => {
            // Base=10, Alloc=1.0, Spec(1)=1.50 => 15
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1
            });
            expect(result).toBeCloseTo(15);
        });

        it('generalist bonus (5+ features) is 1.00', () => {
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 0.2 },
                featureCount: 5
            });
            // Base=10, Alloc=0.2, Spec(5)=1.0 => 2.0
            expect(result).toBeCloseTo(2.0);
        });
    });

    describe('7-multiplier components', () => {
        it('applies Extend multiplier', () => {
            // Base=10, Alloc=1.0, Spec(1)=1.50, Extend=1.5 => 22.5
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                extendLevels: { MOVE_ROLL: 1.5 }
            });
            expect(result).toBeCloseTo(22.5);
        });

        it('applies feature training multiplier', () => {
            // Base=10, Alloc=1.0, Spec(1)=1.50, Train=2.0 => 30
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                featureTraining: { MOVE_ROLL: 2.0 }
            });
            expect(result).toBeCloseTo(30);
        });

        it('caps feature training at 3.0', () => {
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                featureTraining: { MOVE_ROLL: 5.0 } // exceeds cap
            });
            // Base=10, Alloc=1.0, Spec(1)=1.50, Train=3.0 (capped) => 45
            expect(result).toBeCloseTo(45);
        });

        it('caps unit training at 2.0', () => {
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                unitTraining: 5.0 // exceeds cap
            });
            // Base=10, Alloc=1.0, Spec(1)=1.50, UnitTrain=2.0 (capped) => 30
            expect(result).toBeCloseTo(30);
        });

        it('combines feature and unit training', () => {
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                featureTraining: { MOVE_ROLL: 2.0 },
                unitTraining: 1.5
            });
            // Base=10, Alloc=1.0, Spec(1)=1.50, Train=2.0*1.5=3.0 => 45
            expect(result).toBeCloseTo(45);
        });

        it('applies tuning bonus (+20%)', () => {
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                tunedFeature: 'MOVE_ROLL'
            });
            // Base=10, Alloc=1.0, Spec(1)=1.50, Tuning=1.20 => 18
            expect(result).toBeCloseTo(18);
        });

        it('tuning only applies to tuned feature', () => {
            const unitData = {
                typeAllocation: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
                featureCount: 2,
                tunedFeature: 'MOVE_ROLL'
            };
            const moveResult = engine.computeEffectiveStat('MOVE_ROLL', unitData);
            const visionResult = engine.computeEffectiveStat('OPTICAL_VISION', unitData);
            // MOVE_ROLL: 10*0.5*1.25*1.2 = 7.5
            expect(moveResult).toBeCloseTo(7.5);
            // OPTICAL_VISION: 100*0.5*1.25*1.0 = 62.5 (no tuning)
            expect(visionResult).toBeCloseTo(62.5);
        });

        it('applies context multiplier', () => {
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                context: { MOVE_ROLL: 0.5 } // 50% reduction (e.g., terrain penalty)
            });
            // Base=10, Alloc=1.0, Spec(1)=1.50, Context=0.5 => 7.5
            expect(result).toBeCloseTo(7.5);
        });

        it('full 7-multiplier chain', () => {
            const result = engine.computeEffectiveStat('WPN_SHOOT', {
                typeAllocation: { WPN_SHOOT: 0.5, SHIELD_PASSIVE: 0.5 },
                featureCount: 2,
                extendLevels: { WPN_SHOOT: 1.2 },
                featureTraining: { WPN_SHOOT: 1.5 },
                unitTraining: 1.3,
                tunedFeature: 'WPN_SHOOT',
                context: { WPN_SHOOT: 0.9 }
            });
            // Base=100, Alloc=0.5, Spec(2)=1.25, Extend=1.2, Train=1.5*1.3=1.95, Tuning=1.2, Context=0.9
            const expected = 100 * 0.5 * 1.25 * 1.2 * (1.5 * 1.3) * 1.2 * 0.9;
            expect(result).toBeCloseTo(expected);
        });
    });

    describe('Edge cases', () => {
        it('zero allocation produces zero stat', () => {
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 0 },
                featureCount: 1
            });
            expect(result).toBe(0);
        });

        it('missing allocation produces zero stat', () => {
            const result = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { OPTICAL_VISION: 1.0 },
                featureCount: 1
            });
            expect(result).toBe(0);
        });

        it('computeAllStats only includes allocated features', () => {
            const stats = engine.computeAllStats({
                typeAllocation: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
                featureCount: 2
            });
            expect(stats.MOVE_ROLL).toBeCloseTo(6.25);
            expect(stats.OPTICAL_VISION).toBeCloseTo(62.5);
            expect(stats.WPN_SHOOT).toBeUndefined();
        });

        it('default context is 1.0 (no effect)', () => {
            const withContext = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                context: { MOVE_ROLL: 1.0 }
            });
            const withoutContext = engine.computeEffectiveStat('MOVE_ROLL', {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1
            });
            expect(withContext).toBe(withoutContext);
        });
    });

    describe('WPN_SHOOT 4-axis sub-stats', () => {
        it('computeShotSubStats produces 4 axes', () => {
            const sub = engine.computeShotSubStats(100, {
                power: 0.25,
                rate: 0.25,
                range: 0.25,
                accuracy: 0.25
            });
            expect(sub).toHaveProperty('power');
            expect(sub).toHaveProperty('interval');
            expect(sub).toHaveProperty('range');
            expect(sub).toHaveProperty('accuracy');
        });

        it('higher power allocation increases power', () => {
            const balanced = engine.computeShotSubStats(100, {
                power: 0.25, rate: 0.25, range: 0.25, accuracy: 0.25
            });
            const powerFocused = engine.computeShotSubStats(100, {
                power: 0.70, rate: 0.10, range: 0.10, accuracy: 0.10
            });
            expect(powerFocused.power).toBeGreaterThan(balanced.power);
        });

        it('higher range allocation increases range', () => {
            const balanced = engine.computeShotSubStats(100, {
                power: 0.25, rate: 0.25, range: 0.25, accuracy: 0.25
            });
            const rangeFocused = engine.computeShotSubStats(100, {
                power: 0.10, rate: 0.10, range: 0.70, accuracy: 0.10
            });
            expect(rangeFocused.range).toBeGreaterThan(balanced.range);
        });

        it('shot rating scales all sub-stats', () => {
            const lowRating = engine.computeShotSubStats(50, {
                power: 0.25, rate: 0.25, range: 0.25, accuracy: 0.25
            });
            const highRating = engine.computeShotSubStats(200, {
                power: 0.25, rate: 0.25, range: 0.25, accuracy: 0.25
            });
            expect(highRating.power).toBeGreaterThan(lowRating.power);
            expect(highRating.range).toBeGreaterThan(lowRating.range);
        });
    });

    describe('Specialization table', () => {
        it('returns correct bonuses for each feature count', () => {
            expect(engine.getSpecializationBonus(1)).toBe(1.50);
            expect(engine.getSpecializationBonus(2)).toBe(1.25);
            expect(engine.getSpecializationBonus(3)).toBe(1.15);
            expect(engine.getSpecializationBonus(4)).toBe(1.10);
            expect(engine.getSpecializationBonus(5)).toBe(1.00);
        });

        it('6+ features still get 1.00 (no bonus)', () => {
            expect(engine.getSpecializationBonus(6)).toBe(1.00);
            expect(engine.getSpecializationBonus(10)).toBe(1.00);
        });
    });

    describe('Config', () => {
        it('base values use canonical IDs', () => {
            const config = engine.getConfig();
            expect(config.baseValues.MOVE_ROLL).toBe(10);
            expect(config.baseValues.OPTICAL_VISION).toBe(100);
            expect(config.baseValues.WPN_SHOOT).toBe(100);
            expect(config.baseValues.SUBSURFACE_SCAN).toBe(50);
        });

        it('shot base values have 4 axes', () => {
            const config = engine.getConfig();
            expect(config.shotBaseValues).toEqual({
                power: 10,
                rate: 1.0,
                range: 10,
                accuracy: 100
            });
        });
    });

    describe('Type allocation validation', () => {
        it('valid allocation passes', () => {
            const result = engine.validateTypeAllocation({
                MOVE_ROLL: 0.5,
                OPTICAL_VISION: 0.5
            });
            expect(result.valid).toBe(true);
            expect(result.errors.length).toBe(0);
        });

        it('allocation not summing to 1.0 fails', () => {
            const result = engine.validateTypeAllocation({
                MOVE_ROLL: 0.3,
                OPTICAL_VISION: 0.3
            });
            expect(result.valid).toBe(false);
            expect(result.errors.some(e => e.includes('100%'))).toBe(true);
        });

        it('allocation below minimum fails', () => {
            const result = engine.validateTypeAllocation({
                MOVE_ROLL: 0.10,
                OPTICAL_VISION: 0.90
            });
            expect(result.valid).toBe(false);
            expect(result.errors.some(e => e.includes('minimum'))).toBe(true);
        });
    });
});
