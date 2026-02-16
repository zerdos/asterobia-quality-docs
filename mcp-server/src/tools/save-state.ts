import type { HeadlessSim, SaveSlot } from '../sim/headless-sim.js';

export interface SaveStateResult {
  success: boolean;
  slotName: string;
  hash: string;
  tickCount: number;
}

export function saveState(sim: HeadlessSim, slotName: string): SaveStateResult {
  if (!slotName) {
    return { success: false, slotName: '', hash: '', tickCount: 0 };
  }
  const slot = sim.saveState(slotName);
  return {
    success: true,
    slotName,
    hash: slot.hash,
    tickCount: slot.state.tickCount,
  };
}
