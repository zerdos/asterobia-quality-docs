import { FeatureRegistry } from '../../../src/SimCore/domain/FeatureRegistry.js';

export interface FeatureDetail {
  id: string;
  displayName: string;
  category: string;
  isPassive: boolean;
  subAllocKeys: string[] | null;
  version: number;
  isBuiltIn: boolean;
}

export interface GetFeatureResult {
  found: boolean;
  feature: FeatureDetail | null;
  error?: string;
}

export function getFeature(featureId: string): GetFeatureResult {
  if (!featureId) {
    return { found: false, feature: null, error: 'featureId is required' };
  }

  const def = FeatureRegistry.get(featureId);
  if (!def) {
    return { found: false, feature: null, error: `Feature not found: "${featureId}"` };
  }

  return {
    found: true,
    feature: {
      id: def.id,
      displayName: def.displayName,
      category: def.category,
      isPassive: def.isPassive,
      subAllocKeys: def.subAllocKeys ?? null,
      version: def.version,
      isBuiltIn: FeatureRegistry.isBuiltIn(def.id),
    },
  };
}
