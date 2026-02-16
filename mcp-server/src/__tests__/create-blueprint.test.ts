import { describe, it, expect, beforeEach } from 'vitest';
import { createBlueprint } from '../tools/create-blueprint.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

beforeEach(() => {
  resetGlobalRNG(0);
  resetEntityIdCounter();
});

describe('createBlueprint', () => {
  it('creates a custom blueprint', () => {
    const result = createBlueprint({
      name: 'Scout',
      designPct: 60,
      allocations: { move: 0.5, vision: 0.5 },
    });
    expect(result.blueprint).toBeDefined();
    expect(result.blueprint.name).toBe('Scout');
    expect(result.blueprint.designPct).toBe(60);
    expect(result.blueprint.allocations).toEqual({ move: 0.5, vision: 0.5 });
    expect(result.validation.valid).toBe(true);
  });

  it('creates from base_station template', () => {
    const result = createBlueprint({
      name: 'My Base',
      designPct: 100,
      allocations: {},
      template: 'base_station',
    });
    expect(result.blueprint.name).toBe('My Base');
    expect(result.blueprint.allocations).toEqual({
      vision: 0.25,
      research: 0.25,
      design: 0.25,
      produce_repair: 0.25,
    });
    expect(result.validation.valid).toBe(true);
  });

  it('creates from scout template', () => {
    const result = createBlueprint({
      name: 'Fast Scout',
      designPct: 60,
      allocations: {},
      template: 'scout',
    });
    expect(result.blueprint.name).toBe('Fast Scout');
    expect(result.blueprint.allocations).toEqual({
      move: 0.5,
      vision: 0.5,
    });
    expect(result.validation.valid).toBe(true);
  });

  it('returns validation errors for invalid blueprint', () => {
    const result = createBlueprint({
      name: 'Bad',
      designPct: 35,
      allocations: { move: 0.3 },
    });
    expect(result.validation.valid).toBe(false);
    expect(result.validation.errors.length).toBeGreaterThan(0);
  });

  it('generates a UUID for the blueprint', () => {
    const result = createBlueprint({
      name: 'Test',
      designPct: 100,
      allocations: { move: 0.5, vision: 0.5 },
    });
    expect(typeof result.blueprint.id).toBe('string');
    expect((result.blueprint.id as string).length).toBeGreaterThan(0);
  });

  it('sets isSeed true for template blueprints', () => {
    const result = createBlueprint({
      name: 'Base',
      designPct: 100,
      allocations: {},
      template: 'base_station',
    });
    expect(result.blueprint.isSeed).toBe(true);
  });
});
