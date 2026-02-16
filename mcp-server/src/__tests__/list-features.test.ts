import { describe, it, expect } from 'vitest';
import { listFeatures } from '../tools/list-features.js';

describe('listFeatures', () => {
  it('returns all built-in features', () => {
    const result = listFeatures();
    expect(result.count).toBe(13);
    expect(result.features.length).toBe(13);

    const ids = result.features.map(f => f.id);
    expect(ids).toContain('MOVE_ROLL');
    expect(ids).toContain('OPTICAL_VISION');
    expect(ids).toContain('WPN_SHOOT');
    expect(ids).toContain('SHIELD_PASSIVE');
    expect(ids).toContain('RESEARCH');
    expect(ids).toContain('DESIGN');
    expect(ids).toContain('PRODUCE_REPAIR');
    expect(ids).toContain('RADAR');
    expect(ids).toContain('SUBSURFACE_SCAN');
    expect(ids).toContain('MATERA_MINING');
    expect(ids).toContain('MATERA_TRANSPORT');
    expect(ids).toContain('TERRAIN_SHAPING');
    expect(ids).toContain('UNIT_CARRIER');
  });

  it('returns correct feature shape', () => {
    const result = listFeatures();
    const move = result.features.find(f => f.id === 'MOVE_ROLL');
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
    expect(ids).toContain('WPN_SHOOT');
    expect(ids).toContain('SHIELD_PASSIVE');
  });

  it('returns empty for unknown category', () => {
    const result = listFeatures('NonExistent');
    expect(result.count).toBe(0);
    expect(result.features).toEqual([]);
  });

  it('includes subAllocKeys for WPN_SHOOT', () => {
    const result = listFeatures();
    const shot = result.features.find(f => f.id === 'WPN_SHOOT');
    expect(shot!.subAllocKeys).toEqual(['power', 'rate', 'range', 'accuracy']);
  });

  it('filters Sensors category', () => {
    const sensors = listFeatures('Sensors');
    expect(sensors.count).toBe(3);
    const ids = sensors.features.map(f => f.id);
    expect(ids).toContain('OPTICAL_VISION');
    expect(ids).toContain('RADAR');
    expect(ids).toContain('SUBSURFACE_SCAN');
  });
});
