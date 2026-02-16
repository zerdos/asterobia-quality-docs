import type { HeadlessSim } from '../sim/headless-sim.js';

export interface InjectCommandInput {
  type: string;
  [key: string]: unknown;
}

export interface InjectCommandResult {
  success: boolean;
  command: InjectCommandInput;
  pendingCount: number;
}

export function injectCommand(sim: HeadlessSim, command: InjectCommandInput, scheduledTick?: number | null): InjectCommandResult {
  if (!command.type) {
    return { success: false, command, pendingCount: sim.commandQueue.pendingCount };
  }
  sim.commandQueue.enqueue(command, scheduledTick ?? undefined);
  return {
    success: true,
    command,
    pendingCount: sim.commandQueue.pendingCount,
  };
}
