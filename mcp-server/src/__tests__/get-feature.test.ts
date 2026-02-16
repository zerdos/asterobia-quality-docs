import { describe, it, expect } from 'vitest';
import { getFeature } from '../tools/get-feature.js';

describe('getFeature', () => {
  it('returns a known feature', () => {
    const result = getFeature('move');
    expect(result.found).toBe(true);
    expect(result.feature).toBeDefined();
    expect(result.feature!.id).toBe('move');
    expect(result.feature!.displayName).toBe('Movement');
    expect(result.feature!.category).toBe('Movement');
    expect(result.feature!.isPassive).toBe(false);
    expect(result.feature!.version).toBe(1);
    expect(result.feature!.isBuiltIn).toBe(true);
  });

  it('returns subAllocKeys for shot', () => {
    const result = getFeature('shot');
    expect(result.found).toBe(true);
    expect(result.feature!.subAllocKeys).toEqual(['range', 'power', 'rate']);
  });

  it('returns null subAllocKeys for features without sub-allocations', () => {
    const result = getFeature('vision');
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
    const shield = getFeature('shield');
    expect(shield.feature!.isPassive).toBe(true);

    const move = getFeature('move');
    expect(move.feature!.isPassive).toBe(false);
  });
});
