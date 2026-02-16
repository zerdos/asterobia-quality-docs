import { StatsEngine } from '../../../src/SimCore/rules/StatsEngine.js';

export interface UnitDataInput {
  typeAllocation: Record<string, number>;
  featureCount: number;
  featureTraining?: Record<string, number>;
  unitTraining?: number;
  tunedFeature?: string | null;
  extendLevels?: Record<string, number>;
  context?: Record<string, number>;
}

export interface ComputeStatsResult {
  stats: Record<string, number>;
  specializationBonus: number;
  featureCount: number;
}

export function computeStats(unitData: UnitDataInput): ComputeStatsResult {
  const engine = new StatsEngine();

  const stats = engine.computeAllStats(unitData);
  const specBonus = engine.getSpecializationBonus(unitData.featureCount);

  return {
    stats,
    specializationBonus: specBonus,
    featureCount: unitData.featureCount,
  };
}
