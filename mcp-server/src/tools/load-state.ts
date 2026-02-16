import type { HeadlessSim } from '../sim/headless-sim.js';

export interface LoadStateResult {
  success: boolean;
  slotName: string;
  hash: string;
  tickCount: number;
  unitCount: number;
  error?: string;
}

export function loadState(sim: HeadlessSim, slotName: string): LoadStateResult {
  if (!slotName) {
    return { success: false, slotName: '', hash: '', tickCount: 0, unitCount: 0, error: 'No slot name provided' };
  }
  const slot = sim.loadState(slotName);
  if (!slot) {
    return { success: false, slotName, hash: '', tickCount: 0, unitCount: 0, error: `Save slot '${slotName}' not found` };
  }
  return {
    success: true,
    slotName,
    hash: sim.getHash(),
    tickCount: sim.simLoop.tickCount,
    unitCount: sim.units.length,
  };
}
