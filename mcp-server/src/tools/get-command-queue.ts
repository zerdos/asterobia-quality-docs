import type { HeadlessSim } from '../sim/headless-sim.js';

export interface CommandQueueResult {
  pendingCount: number;
  historyCount: number;
  pending: unknown[];
  recentHistory: unknown[];
}

export function getCommandQueue(sim: HeadlessSim): CommandQueueResult {
  return {
    pendingCount: sim.commandQueue.pendingCount,
    historyCount: sim.commandQueue.historyCount,
    pending: sim.commandQueue.getPending(),
    recentHistory: sim.commandQueue.getRecentHistory(20),
  };
}
