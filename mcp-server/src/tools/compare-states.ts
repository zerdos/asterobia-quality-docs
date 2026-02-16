import type { HeadlessSim } from '../sim/headless-sim.js';
import { compareStates as compare } from '../../../src/SimCore/runtime/StateSurface.js';

export interface CompareStatesResult {
  equal: boolean;
  diffs: string[];
  slotA: string;
  slotB: string;
  error?: string;
}

/**
 * Compare two saved state slots, or a saved slot vs current state.
 * Uses backup/restore to avoid mutating the sim permanently.
 */
export function compareStates(sim: HeadlessSim, slotA: string, slotB?: string): CompareStatesResult {
  if (!slotA) {
    return { equal: false, diffs: [], slotA: '', slotB: '', error: 'slotA is required' };
  }

  const effectiveSlotB = slotB || 'current';

  // Save current state to a temporary backup slot
  const backupSlot = '__compare_backup__';
  sim.saveState(backupSlot);

  // Load slotA to get its state data
  const slotAData = sim.loadState(slotA);
  if (!slotAData) {
    sim.loadState(backupSlot);
    return { equal: false, diffs: [], slotA, slotB: effectiveSlotB, error: `Save slot "${slotA}" not found` };
  }
  const stateA = slotAData.state;

  // Get stateB: either from another slot or from the backup (= original current state)
  let stateB;
  if (slotB) {
    const slotBData = sim.loadState(slotB);
    if (!slotBData) {
      sim.loadState(backupSlot);
      return { equal: false, diffs: [], slotA, slotB, error: `Save slot "${slotB}" not found` };
    }
    stateB = slotBData.state;
  } else {
    // Use the backup which is the "current" state before comparison
    const backupData = sim.loadState(backupSlot);
    stateB = backupData!.state;
  }

  // Restore original state
  sim.loadState(backupSlot);

  // Compare the two states
  const result = compare(stateA, stateB);

  return {
    equal: result.equal,
    diffs: result.differences,
    slotA,
    slotB: effectiveSlotB,
  };
}
