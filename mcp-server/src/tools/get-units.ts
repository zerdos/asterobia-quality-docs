import type { HeadlessSim } from '../sim/headless-sim.js';
import type { UnitState } from '../sim/headless-unit.js';

export function getUnits(sim: HeadlessSim): UnitState[] {
  return sim.units.map(u => u.serialize());
}
