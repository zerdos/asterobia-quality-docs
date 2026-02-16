import type { HeadlessSim } from '../sim/headless-sim.js';

export interface HashStateResult {
  hash: string;
  tickCount: number;
  unitCount: number;
}

export function hashSimState(sim: HeadlessSim): HashStateResult {
  return {
    hash: sim.getHash(),
    tickCount: sim.simLoop.tickCount,
    unitCount: sim.units.length,
  };
}
