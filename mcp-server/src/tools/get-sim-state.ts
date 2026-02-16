import type { HeadlessSim } from '../sim/headless-sim.js';

export interface SimStateResult {
  tickCount: number;
  unitCount: number;
  selectedUnitId: number | null;
  rngState: { seed: number; state: number; callCount: number };
  entityIdCounter: number;
  hash: string;
}

export function getSimState(sim: HeadlessSim): SimStateResult {
  return {
    tickCount: sim.simLoop.tickCount,
    unitCount: sim.units.length,
    selectedUnitId: sim.selectedUnit?.id ?? null,
    rngState: sim.getRngState(),
    entityIdCounter: sim.getEntityIdCounter(),
    hash: sim.getHash(),
  };
}
