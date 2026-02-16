import { HeadlessSim } from '../sim/headless-sim.js';
import { resetGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter } from '../../../src/SimCore/runtime/IdGenerator.js';

export interface CommandScript {
  tick: number;
  command: Record<string, unknown>;
}

export interface DeterminismResult {
  deterministic: boolean;
  ticks: number;
  seed: number;
  hash1: string;
  hash2: string;
  firstMismatchTick: number | null;
}

export function verifyDeterminism(
  seed: number,
  ticks: number,
  commands: CommandScript[]
): DeterminismResult {
  // Run 1
  resetGlobalRNG(seed);
  resetEntityIdCounter();
  const sim1 = new HeadlessSim(seed);
  for (const { tick, command } of commands) {
    sim1.commandQueue.enqueue(command, tick);
  }
  sim1.runTicks(ticks);

  // Run 2
  resetGlobalRNG(seed);
  resetEntityIdCounter();
  const sim2 = new HeadlessSim(seed);
  for (const { tick, command } of commands) {
    sim2.commandQueue.enqueue(command, tick);
  }
  sim2.runTicks(ticks);

  // Compare per-tick hashes
  let firstMismatchTick: number | null = null;
  for (let i = 0; i < sim1.tickHashes.length; i++) {
    if (sim1.tickHashes[i].hash !== sim2.tickHashes[i].hash) {
      firstMismatchTick = sim1.tickHashes[i].tick;
      break;
    }
  }

  return {
    deterministic: firstMismatchTick === null,
    ticks,
    seed,
    hash1: sim1.getHash(),
    hash2: sim2.getHash(),
    firstMismatchTick,
  };
}
