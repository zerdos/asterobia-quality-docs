import { FeatureRegistry } from '../../../src/SimCore/domain/FeatureRegistry.js';

export interface FeatureInfo {
  id: string;
  displayName: string;
  category: string;
  isPassive: boolean;
  subAllocKeys: string[] | null;
}

export interface ListFeaturesResult {
  features: FeatureInfo[];
  count: number;
}

export function listFeatures(category?: string): ListFeaturesResult {
  const all = category
    ? FeatureRegistry.getByCategory(category)
    : FeatureRegistry.getAll();

  const features: FeatureInfo[] = all.map(f => ({
    id: f.id,
    displayName: f.displayName,
    category: f.category,
    isPassive: f.isPassive,
    subAllocKeys: f.subAllocKeys ?? null,
  }));

  return { features, count: features.length };
}
