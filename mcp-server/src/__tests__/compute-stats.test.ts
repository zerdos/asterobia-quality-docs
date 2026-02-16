import { describe, it, expect } from 'vitest';
import { computeStats } from '../tools/compute-stats.js';

describe('computeStats', () => {
  it('computes basic stats for a 2-feature scout', () => {
    const result = computeStats({
      typeAllocation: { move: 0.5, vision: 0.5 },
      featureCount: 2,
    });
    // base * allocation * spec bonus (1.25 for 2 features)
    // move: 10 * 0.5 * 1.25 = 6.25
    // vision: 100 * 0.5 * 1.25 = 62.5
    expect(result.stats.move).toBeCloseTo(6.25);
    expect(result.stats.vision).toBeCloseTo(62.5);
    expect(result.stats.shot).toBe(0);
    expect(result.stats.shield).toBe(0);
    expect(result.specializationBonus).toBe(1.25);
    expect(result.featureCount).toBe(2);
  });

  it('computes stats for a specialist (1 feature)', () => {
    const result = computeStats({
      typeAllocation: { move: 1.0 },
      featureCount: 1,
    });
    // 10 * 1.0 * 1.50 = 15
    expect(result.stats.move).toBeCloseTo(15);
    expect(result.specializationBonus).toBe(1.50);
  });

  it('applies feature training', () => {
    const result = computeStats({
      typeAllocation: { move: 0.5, vision: 0.5 },
      featureCount: 2,
      featureTraining: { move: 2.0 },
    });
    // move: 10 * 0.5 * 1.25 * 2.0 = 12.5
    expect(result.stats.move).toBeCloseTo(12.5);
    // vision: no training, still 62.5
    expect(result.stats.vision).toBeCloseTo(62.5);
  });

  it('applies tuning bonus', () => {
    const result = computeStats({
      typeAllocation: { move: 0.5, vision: 0.5 },
      featureCount: 2,
      tunedFeature: 'move',
    });
    // move: 10 * 0.5 * 1.25 * 1.20 = 7.5
    expect(result.stats.move).toBeCloseTo(7.5);
    // vision: not tuned, 62.5
    expect(result.stats.vision).toBeCloseTo(62.5);
  });

  it('applies damage modifier', () => {
    const result = computeStats({
      typeAllocation: { move: 0.5, vision: 0.5 },
      featureCount: 2,
      damage: { move: 0.5 },
    });
    // move: 10 * 0.5 * 1.25 * 0.5 = 3.125
    expect(result.stats.move).toBeCloseTo(3.125);
    // vision: no damage, full
    expect(result.stats.vision).toBeCloseTo(62.5);
  });

  it('caps feature training at 3.0', () => {
    const result = computeStats({
      typeAllocation: { move: 1.0 },
      featureCount: 1,
      featureTraining: { move: 5.0 }, // exceeds cap
    });
    // 10 * 1.0 * 1.50 * 3.0 (capped) = 45
    expect(result.stats.move).toBeCloseTo(45);
  });

  it('applies amortization', () => {
    const result = computeStats({
      typeAllocation: { shield: 1.0 },
      featureCount: 1,
      amortization: 0.8,
    });
    // 100 * 1.0 * 1.50 * 0.8 = 120
    expect(result.stats.shield).toBeCloseTo(120);
  });
});
