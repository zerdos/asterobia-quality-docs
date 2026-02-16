import { TypeBlueprint, createSeedBlueprint, createScoutSeedBlueprint } from '../../../src/SimCore/domain/TypeBlueprint.js';
import { validateBlueprint } from '../../../src/SimCore/rules/BlueprintValidator.js';

export interface CreateBlueprintInput {
  name: string;
  designPct: number;
  allocations: Record<string, number>;
  subAllocations?: Record<string, Record<string, number>>;
  template?: 'base_station' | 'scout';
}

export interface CreateBlueprintResult {
  blueprint: Record<string, unknown>;
  validation: {
    valid: boolean;
    errors: string[];
    warnings: string[];
  };
}

export function createBlueprint(input: CreateBlueprintInput): CreateBlueprintResult {
  let bp: TypeBlueprint;

  if (input.template === 'base_station') {
    bp = createSeedBlueprint();
  } else if (input.template === 'scout') {
    bp = createScoutSeedBlueprint();
  } else {
    bp = new TypeBlueprint({
      ownerId: 'local',
      name: input.name,
      designPct: input.designPct,
      allocations: input.allocations,
      subAllocations: input.subAllocations || {},
    });
  }

  // Override name if provided (even with template)
  if (input.name) {
    bp.name = input.name;
  }

  const serialized = bp.serialize();

  // Pass config override to bypass localStorage
  const result = validateBlueprint(bp, {});

  return {
    blueprint: serialized,
    validation: {
      valid: result.valid,
      errors: result.errors,
      warnings: result.warnings,
    },
  };
}
