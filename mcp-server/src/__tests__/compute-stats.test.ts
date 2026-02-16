import { describe, it, expect } from 'vitest';
import { computeStats } from '../tools/compute-stats.js';

describe('computeStats', () => {
  it('computes basic stats for a 2-feature scout', () => {
    const result = computeStats({
      typeAllocation: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
      featureCount: 2,
    });
    // base * allocation * spec bonus (1.25 for 2 features)
    // MOVE_ROLL: 10 * 0.5 * 1.25 = 6.25
    // OPTICAL_VISION: 100 * 0.5 * 1.25 = 62.5
    expect(result.stats.MOVE_ROLL).toBeCloseTo(6.25);
    expect(result.stats.OPTICAL_VISION).toBeCloseTo(62.5);
    expect(result.specializationBonus).toBe(1.25);
    expect(result.featureCount).toBe(2);
  });

  it('computes stats for a specialist (1 feature)', () => {
    const result = computeStats({
      typeAllocation: { MOVE_ROLL: 1.0 },
      featureCount: 1,
    });
    // 10 * 1.0 * 1.50 = 15
    expect(result.stats.MOVE_ROLL).toBeCloseTo(15);
    expect(result.specializationBonus).toBe(1.50);
  });

  it('applies feature training', () => {
    const result = computeStats({
      typeAllocation: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
      featureCount: 2,
      featureTraining: { MOVE_ROLL: 2.0 },
    });
    // MOVE_ROLL: 10 * 0.5 * 1.25 * 2.0 = 12.5
    expect(result.stats.MOVE_ROLL).toBeCloseTo(12.5);
    // OPTICAL_VISION: no training, still 62.5
    expect(result.stats.OPTICAL_VISION).toBeCloseTo(62.5);
  });

  it('applies tuning bonus', () => {
    const result = computeStats({
      typeAllocation: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 },
      featureCount: 2,
      tunedFeature: 'MOVE_ROLL',
    });
    // MOVE_ROLL: 10 * 0.5 * 1.25 * 1.20 = 7.5
    expect(result.stats.MOVE_ROLL).toBeCloseTo(7.5);
    // OPTICAL_VISION: not tuned, 62.5
    expect(result.stats.OPTICAL_VISION).toBeCloseTo(62.5);
  });

  it('returns zero for unallocated features', () => {
    const result = computeStats({
      typeAllocation: { MOVE_ROLL: 1.0 },
      featureCount: 1,
    });
    expect(result.stats.MOVE_ROLL).toBeCloseTo(15);
    // Features not in allocation should not appear in stats
    expect(result.stats.OPTICAL_VISION).toBeUndefined();
  });

  it('caps feature training at 3.0', () => {
    const result = computeStats({
      typeAllocation: { MOVE_ROLL: 1.0 },
      featureCount: 1,
      featureTraining: { MOVE_ROLL: 5.0 }, // exceeds cap
    });
    // 10 * 1.0 * 1.50 * 3.0 (capped) = 45
    expect(result.stats.MOVE_ROLL).toBeCloseTo(45);
  });

  it('zero allocation produces zero stat', () => {
    const result = computeStats({
      typeAllocation: { MOVE_ROLL: 0, OPTICAL_VISION: 1.0 },
      featureCount: 1,
    });
    // MOVE_ROLL has 0 allocation, should not appear (computeAllStats only includes > 0)
    expect(result.stats.MOVE_ROLL).toBeUndefined();
    // OPTICAL_VISION: 100 * 1.0 * 1.50 = 150
    expect(result.stats.OPTICAL_VISION).toBeCloseTo(150);
  });
});
