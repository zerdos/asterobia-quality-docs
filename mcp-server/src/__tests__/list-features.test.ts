import { describe, it, expect } from 'vitest';
import { listFeatures } from '../tools/list-features.js';

describe('listFeatures', () => {
  it('returns all built-in features', () => {
    const result = listFeatures();
    expect(result.count).toBe(8);
    expect(result.features.length).toBe(8);

    const ids = result.features.map(f => f.id);
    expect(ids).toContain('move');
    expect(ids).toContain('vision');
    expect(ids).toContain('shot');
    expect(ids).toContain('shield');
    expect(ids).toContain('research');
    expect(ids).toContain('design');
    expect(ids).toContain('produce_repair');
    expect(ids).toContain('radar');
  });

  it('returns correct feature shape', () => {
    const result = listFeatures();
    const move = result.features.find(f => f.id === 'move');
    expect(move).toBeDefined();
    expect(move!.displayName).toBe('Movement');
    expect(move!.category).toBe('Movement');
    expect(move!.isPassive).toBe(false);
    expect(move!.subAllocKeys).toBeNull();
  });

  it('filters by category', () => {
    const combat = listFeatures('Combat');
    expect(combat.count).toBe(2);
    const ids = combat.features.map(f => f.id);
    expect(ids).toContain('shot');
    expect(ids).toContain('shield');
  });

  it('returns empty for unknown category', () => {
    const result = listFeatures('NonExistent');
    expect(result.count).toBe(0);
    expect(result.features).toEqual([]);
  });

  it('includes subAllocKeys for shot', () => {
    const result = listFeatures();
    const shot = result.features.find(f => f.id === 'shot');
    expect(shot!.subAllocKeys).toEqual(['range', 'power', 'rate']);
  });

  it('filters Sensors category', () => {
    const sensors = listFeatures('Sensors');
    expect(sensors.count).toBe(2);
    const ids = sensors.features.map(f => f.id);
    expect(ids).toContain('vision');
    expect(ids).toContain('radar');
  });
});
