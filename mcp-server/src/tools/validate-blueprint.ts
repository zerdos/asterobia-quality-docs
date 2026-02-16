import { validateBlueprint as validate } from '../../../src/SimCore/rules/BlueprintValidator.js';

export interface BlueprintInput {
  id: string;
  ownerId: string;
  name: string;
  designPct: number;
  allocations: Record<string, number>;
  subAllocations?: Record<string, Record<string, number>>;
}

export interface ValidateBlueprintResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateBlueprint(blueprint: BlueprintInput): ValidateBlueprintResult {
  if (!blueprint) {
    return { valid: false, errors: ['Blueprint is required'], warnings: [] };
  }

  const bp = {
    id: blueprint.id,
    ownerId: blueprint.ownerId,
    name: blueprint.name,
    designPct: blueprint.designPct,
    allocations: blueprint.allocations || {},
    subAllocations: blueprint.subAllocations || {},
  };

  // Pass config override to bypass localStorage (not available in Node.js)
  const result = validate(bp, {});
  return {
    valid: result.valid,
    errors: result.errors,
    warnings: result.warnings,
  };
}
