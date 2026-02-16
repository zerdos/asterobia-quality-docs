import type { HeadlessSim } from '../sim/headless-sim.js';

export interface StepResult {
  ticksBefore: number;
  ticksAfter: number;
  ticksAdvanced: number;
  unitCount: number;
  hash: string;
}

export function stepSimulation(sim: HeadlessSim, ticks: number): StepResult {
  const ticksBefore = sim.simLoop.tickCount;
  const count = Math.max(0, Math.floor(ticks));
  if (count > 0) {
    sim.runTicks(count);
  }
  return {
    ticksBefore,
    ticksAfter: sim.simLoop.tickCount,
    ticksAdvanced: sim.simLoop.tickCount - ticksBefore,
    unitCount: sim.units.length,
    hash: sim.getHash(),
  };
}
