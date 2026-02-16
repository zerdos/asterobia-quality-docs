import { describe, it, expect } from 'vitest';
import { StatsEngine, DEFAULT_STATS_CONFIG } from '../rules/StatsEngine.js';

describe('StatsEngine', () => {
    describe('7-multiplier formula', () => {
        it('computes Base x Alloc x Spec x Extend x Train x Tuning x Context', () => {
            const engine = new StatsEngine();
            const unitData = {
                typeAllocation: { MOVE_ROLL: 0.5 },
                featureCount: 2,
                extendLevels: { MOVE_ROLL: 1.5 },
                featureTraining: { MOVE_ROLL: 2.0 },
                unitTraining: 1.5,
                tunedFeature: 'MOVE_ROLL',
                context: { MOVE_ROLL: 0.8 }
            };

            const result = engine.computeEffectiveStat('MOVE_ROLL', unitData);

            // Base(10) x Alloc(0.5) x Spec(1.25) x Extend(1.5) x Train(2.0*1.5) x Tuning(1.2) x Context(0.8)
            const expected = 10 * 0.5 * 1.25 * 1.5 * (2.0 * 1.5) * 1.2 * 0.8;
            expect(result).toBeCloseTo(expected, 5);
        });

        it('returns 0 for unallocated features', () => {
            const engine = new StatsEngine();
            const unitData = {
                typeAllocation: { MOVE_ROLL: 0.5 },
                featureCount: 1
            };

            expect(engine.computeEffectiveStat('OPTICAL_VISION', unitData)).toBe(0);
        });

        it('applies default 1.0 for missing multipliers', () => {
            const engine = new StatsEngine();
            const unitData = {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1
            };

            // Base(10) x Alloc(1.0) x Spec(1.5) x Extend(1.0) x Train(1.0*1.0) x Tuning(1.0) x Context(1.0)
            const expected = 10 * 1.0 * 1.5 * 1.0 * 1.0 * 1.0 * 1.0;
            expect(engine.computeEffectiveStat('MOVE_ROLL', unitData)).toBeCloseTo(expected, 5);
        });

        it('caps feature training at 3.0', () => {
            const engine = new StatsEngine();
            const unitData = {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                featureTraining: { MOVE_ROLL: 5.0 },  // exceeds cap
                unitTraining: 1.0
            };

            // Should use capped value 3.0
            const expected = 10 * 1.0 * 1.5 * 1.0 * (3.0 * 1.0) * 1.0 * 1.0;
            expect(engine.computeEffectiveStat('MOVE_ROLL', unitData)).toBeCloseTo(expected, 5);
        });

        it('caps unit training at 2.0', () => {
            const engine = new StatsEngine();
            const unitData = {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1,
                featureTraining: { MOVE_ROLL: 1.0 },
                unitTraining: 5.0  // exceeds cap
            };

            // Should use capped value 2.0
            const expected = 10 * 1.0 * 1.5 * 1.0 * (1.0 * 2.0) * 1.0 * 1.0;
            expect(engine.computeEffectiveStat('MOVE_ROLL', unitData)).toBeCloseTo(expected, 5);
        });

        it('applies tuning bonus only to tuned feature', () => {
            const engine = new StatsEngine();
            const unitData = {
                typeAllocation: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
                featureCount: 2,
                tunedFeature: 'MOVE_ROLL'
            };

            const moveStat = engine.computeEffectiveStat('MOVE_ROLL', unitData);
            const visionStat = engine.computeEffectiveStat('OPTICAL_VISION', unitData);

            // MOVE_ROLL gets 1.2 tuning, OPTICAL_VISION gets 1.0
            expect(moveStat / visionStat).toBeCloseTo(
                (10 * 1.2) / (100 * 1.0), 5
            );
        });
    });

    describe('Specialization bonus', () => {
        it('returns 1.5 for 1 feature', () => {
            const engine = new StatsEngine();
            expect(engine.getSpecializationBonus(1)).toBe(1.50);
        });

        it('returns 1.25 for 2 features', () => {
            const engine = new StatsEngine();
            expect(engine.getSpecializationBonus(2)).toBe(1.25);
        });

        it('returns 1.0 for 5+ features', () => {
            const engine = new StatsEngine();
            expect(engine.getSpecializationBonus(5)).toBe(1.00);
            expect(engine.getSpecializationBonus(8)).toBe(1.00);
        });
    });

    describe('computeAllStats', () => {
        it('returns stats for all allocated features using canonical IDs', () => {
            const engine = new StatsEngine();
            const unitData = {
                typeAllocation: {
                    MOVE_ROLL: 0.5,
                    OPTICAL_VISION: 0.5
                },
                featureCount: 2
            };

            const stats = engine.computeAllStats(unitData);
            expect(stats).toHaveProperty('MOVE_ROLL');
            expect(stats).toHaveProperty('OPTICAL_VISION');
            expect(stats.MOVE_ROLL).toBeGreaterThan(0);
            expect(stats.OPTICAL_VISION).toBeGreaterThan(0);
        });

        it('does not include unallocated features', () => {
            const engine = new StatsEngine();
            const unitData = {
                typeAllocation: { MOVE_ROLL: 1.0 },
                featureCount: 1
            };

            const stats = engine.computeAllStats(unitData);
            expect(stats).toHaveProperty('MOVE_ROLL');
            expect(stats).not.toHaveProperty('OPTICAL_VISION');
        });
    });

    describe('4-axis shot sub-stats', () => {
        it('computes power, interval, range, accuracy', () => {
            const engine = new StatsEngine();
            const result = engine.computeShotSubStats(100, {
                power: 0.25,
                rate: 0.25,
                range: 0.25,
                accuracy: 0.25
            });

            expect(result).toHaveProperty('power');
            expect(result).toHaveProperty('interval');
            expect(result).toHaveProperty('range');
            expect(result).toHaveProperty('accuracy');
        });

        it('higher allocation increases stat proportionally', () => {
            const engine = new StatsEngine();
            const balanced = engine.computeShotSubStats(100, {
                power: 0.25,
                rate: 0.25,
                range: 0.25,
                accuracy: 0.25
            });

            const powerFocused = engine.computeShotSubStats(100, {
                power: 0.70,
                rate: 0.10,
                range: 0.10,
                accuracy: 0.10
            });

            expect(powerFocused.power).toBeGreaterThan(balanced.power);
            expect(powerFocused.range).toBeLessThan(balanced.range);
            expect(powerFocused.accuracy).toBeLessThan(balanced.accuracy);
        });

        it('accuracy uses base value of 100', () => {
            const engine = new StatsEngine();
            const result = engine.computeShotSubStats(100, {
                power: 0.0,
                rate: 0.0,
                range: 0.0,
                accuracy: 1.0
            });

            // base.accuracy(100) * accuracyPct(1.0) * shotFactor(1.0) = 100
            expect(result.accuracy).toBeCloseTo(100, 5);
        });

        it('shot rating scales all sub-stats', () => {
            const engine = new StatsEngine();
            const alloc = { power: 0.25, rate: 0.25, range: 0.25, accuracy: 0.25 };

            const low = engine.computeShotSubStats(50, alloc);
            const high = engine.computeShotSubStats(200, alloc);

            expect(high.power).toBeGreaterThan(low.power);
            expect(high.range).toBeGreaterThan(low.range);
            expect(high.accuracy).toBeGreaterThan(low.accuracy);
        });
    });

    describe('DEFAULT_STATS_CONFIG', () => {
        it('has canonical feature IDs in baseValues', () => {
            expect(DEFAULT_STATS_CONFIG.baseValues).toHaveProperty('MOVE_ROLL');
            expect(DEFAULT_STATS_CONFIG.baseValues).toHaveProperty('OPTICAL_VISION');
            expect(DEFAULT_STATS_CONFIG.baseValues).toHaveProperty('WPN_SHOOT');
            expect(DEFAULT_STATS_CONFIG.baseValues).toHaveProperty('SHIELD_PASSIVE');
            expect(DEFAULT_STATS_CONFIG.baseValues).toHaveProperty('RESEARCH');
            expect(DEFAULT_STATS_CONFIG.baseValues).toHaveProperty('SUBSURFACE_SCAN');
        });

        it('has 4-axis shotBaseValues', () => {
            expect(DEFAULT_STATS_CONFIG.shotBaseValues).toHaveProperty('power');
            expect(DEFAULT_STATS_CONFIG.shotBaseValues).toHaveProperty('rate');
            expect(DEFAULT_STATS_CONFIG.shotBaseValues).toHaveProperty('range');
            expect(DEFAULT_STATS_CONFIG.shotBaseValues).toHaveProperty('accuracy');
        });

        it('does not have old feature IDs in baseValues', () => {
            expect(DEFAULT_STATS_CONFIG.baseValues).not.toHaveProperty('move');
            expect(DEFAULT_STATS_CONFIG.baseValues).not.toHaveProperty('vision');
            expect(DEFAULT_STATS_CONFIG.baseValues).not.toHaveProperty('shot');
            expect(DEFAULT_STATS_CONFIG.baseValues).not.toHaveProperty('shield');
        });
    });

    describe('Allocation validation with canonical IDs', () => {
        it('validates correct allocation', () => {
            const engine = new StatsEngine();
            const result = engine.validateTypeAllocation({
                MOVE_ROLL: 0.5,
                OPTICAL_VISION: 0.5
            });
            expect(result.valid).toBe(true);
            expect(result.errors.length).toBe(0);
        });

        it('rejects allocation below minimum', () => {
            const engine = new StatsEngine();
            const result = engine.validateTypeAllocation({
                MOVE_ROLL: 0.90,
                OPTICAL_VISION: 0.10  // below 20% minimum
            });
            expect(result.valid).toBe(false);
            expect(result.errors.length).toBeGreaterThan(0);
        });

        it('rejects allocation not summing to 100%', () => {
            const engine = new StatsEngine();
            const result = engine.validateTypeAllocation({
                MOVE_ROLL: 0.3,
                OPTICAL_VISION: 0.3
            });
            expect(result.valid).toBe(false);
        });
    });
});
