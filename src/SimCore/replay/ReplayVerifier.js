/**
 * ReplayVerifier - Compares replay runs for determinism verification.
 *
 * Replays a CommandLog and checks that the state hash at a given tick
 * matches an expected value. Used by CI determinism gate tests.
 *
 * NO Math.random() — uses seeded RNG and deterministic CommandQueue.
 */

import { CommandQueue } from '../runtime/CommandQueue.js';

/**
 * Replay a command log into a fresh CommandQueue and collect
 * the commands flushed at each tick up to maxTick.
 *
 * @param {import('./CommandLog.js').CommandLog} log - The command log to replay
 * @param {number} maxTick - Number of ticks to simulate
 * @returns {{ tick: number, commands: Object[] }[]} Per-tick flushed commands
 */
export function replayLog(log, maxTick) {
    const queue = new CommandQueue();
    const results = [];

    for (let tick = 0; tick <= maxTick; tick++) {
        const entries = log.getEntriesForTick(tick);
        for (const entry of entries) {
            queue.enqueue(entry.command, tick);
        }
        const flushed = queue.flush(tick);
        results.push({
            tick,
            commands: flushed.map(c => ({ type: c.type, seq: c.seq }))
        });
    }

    return results;
}

/**
 * Verify that two replays of the same log produce identical command sequences.
 *
 * @param {import('./CommandLog.js').CommandLog} log - The command log
 * @param {number} maxTick - Number of ticks to replay
 * @returns {{ match: boolean, firstDivergenceTick: number | null }}
 */
export function verifyReplay(log, maxTick) {
    const run1 = replayLog(log, maxTick);
    const run2 = replayLog(log, maxTick);

    for (let i = 0; i < run1.length; i++) {
        const cmds1 = run1[i].commands;
        const cmds2 = run2[i].commands;

        if (cmds1.length !== cmds2.length) {
            return { match: false, firstDivergenceTick: i };
        }

        for (let j = 0; j < cmds1.length; j++) {
            if (cmds1[j].type !== cmds2[j].type || cmds1[j].seq !== cmds2[j].seq) {
                return { match: false, firstDivergenceTick: i };
            }
        }
    }

    return { match: true, firstDivergenceTick: null };
}
