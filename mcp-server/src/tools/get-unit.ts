import type { HeadlessSim } from '../sim/headless-sim.js';
import type { UnitState } from '../sim/headless-unit.js';

export interface GetUnitResult {
  found: boolean;
  unit: UnitState | null;
}

export function getUnit(sim: HeadlessSim, unitId: number): GetUnitResult {
  const unit = sim.units.find(u => u.id === unitId);
  if (!unit) return { found: false, unit: null };
  return { found: true, unit: unit.serialize() };
}
