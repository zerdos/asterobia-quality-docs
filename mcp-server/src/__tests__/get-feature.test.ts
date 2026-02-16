import { describe, it, expect } from 'vitest';
import { getFeature } from '../tools/get-feature.js';

describe('getFeature', () => {
  it('returns a known feature by canonical ID', () => {
    const result = getFeature('MOVE_ROLL');
    expect(result.found).toBe(true);
    expect(result.feature).toBeDefined();
    expect(result.feature!.id).toBe('MOVE_ROLL');
    expect(result.feature!.displayName).toBe('Movement');
    expect(result.feature!.category).toBe('Movement');
    expect(result.feature!.isPassive).toBe(false);
    expect(result.feature!.version).toBe(2);
    expect(result.feature!.isBuiltIn).toBe(true);
  });

  it('resolves old ID to canonical via backward compat', () => {
    const result = getFeature('move');
    expect(result.found).toBe(true);
    expect(result.feature!.id).toBe('MOVE_ROLL');
  });

  it('returns subAllocKeys for WPN_SHOOT', () => {
    const result = getFeature('WPN_SHOOT');
    expect(result.found).toBe(true);
    expect(result.feature!.subAllocKeys).toEqual(['power', 'rate', 'range', 'accuracy']);
  });

  it('returns null subAllocKeys for features without sub-allocations', () => {
    const result = getFeature('OPTICAL_VISION');
    expect(result.found).toBe(true);
    expect(result.feature!.subAllocKeys).toBeNull();
  });

  it('returns error for unknown feature', () => {
    const result = getFeature('nonexistent');
    expect(result.found).toBe(false);
    expect(result.feature).toBeNull();
    expect(result.error).toContain('nonexistent');
  });

  it('returns error for empty featureId', () => {
    const result = getFeature('');
    expect(result.found).toBe(false);
    expect(result.error).toBe('featureId is required');
  });

  it('returns passive flag correctly', () => {
    const shield = getFeature('SHIELD_PASSIVE');
    expect(shield.feature!.isPassive).toBe(true);

    const move = getFeature('MOVE_ROLL');
    expect(move.feature!.isPassive).toBe(false);
  });
});
