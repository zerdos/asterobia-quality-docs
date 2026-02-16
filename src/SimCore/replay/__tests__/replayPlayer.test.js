import { describe, it, expect, beforeEach } from 'vitest';
import { CommandLog } from '../CommandLog.js';
import { ReplayPlayer } from '../ReplayPlayer.js';
import { CommandQueue } from '../../runtime/CommandQueue.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

describe('ReplayPlayer', () => {
    let log;
    let queue;
    let player;

    beforeEach(() => {
        resetEntityIdCounter();
        log = new CommandLog();
        queue = new CommandQueue();
        player = new ReplayPlayer(log, queue);
    });

    describe('initial state', () => {
        it('starts not playing', () => {
            expect(player.isPlaying()).toBe(false);
            expect(player.getCurrentTick()).toBe(0);
        });

        it('tick does nothing when not playing', () => {
            log.record(0, { type: 'MOVE', x: 10 });
            const result = player.tick();
            expect(result.commandsEnqueued).toBe(0);
            expect(result.done).toBe(false);
        });
    });

    describe('playback', () => {
        it('start begins playback from tick 0', () => {
            player.start();
            expect(player.isPlaying()).toBe(true);
            expect(player.getCurrentTick()).toBe(0);
        });

        it('tick enqueues commands for the current tick', () => {
            log.record(0, { type: 'MOVE', x: 10 });
            log.record(0, { type: 'SELECT', unitId: 1 });
            log.record(1, { type: 'DESELECT' });

            player.start();
            const result0 = player.tick();
            expect(result0.tick).toBe(0);
            expect(result0.commandsEnqueued).toBe(2);
            expect(player.getCurrentTick()).toBe(1);

            const result1 = player.tick();
            expect(result1.tick).toBe(1);
            expect(result1.commandsEnqueued).toBe(1);
            expect(player.getCurrentTick()).toBe(2);
        });

        it('tick returns 0 for ticks with no commands', () => {
            log.record(0, { type: 'A' });
            log.record(5, { type: 'B' });

            player.start();
            player.tick(); // tick 0: 1 command
            const result1 = player.tick(); // tick 1: no commands
            expect(result1.commandsEnqueued).toBe(0);
            expect(result1.tick).toBe(1);
        });

        it('playback stops when past the last recorded tick', () => {
            log.record(0, { type: 'A' });
            log.record(1, { type: 'B' });

            player.start();
            const result0 = player.tick(); // tick 0, advances to 1
            expect(result0.done).toBe(false);
            expect(result0.commandsEnqueued).toBe(1);

            const result1 = player.tick(); // tick 1 (maxTick), advances to 2 (past end)
            expect(result1.done).toBe(true);
            expect(result1.commandsEnqueued).toBe(1);
            expect(player.isPlaying()).toBe(false);

            // Further ticks do nothing
            const afterEnd = player.tick();
            expect(afterEnd.commandsEnqueued).toBe(0);
        });

        it('commands are enqueued with scheduledTick', () => {
            log.record(3, { type: 'MOVE', x: 50 });

            player.start();
            // Advance to tick 3
            player.tick(); // 0
            player.tick(); // 1
            player.tick(); // 2
            player.tick(); // 3

            // The command should be in the queue with scheduledTick=3
            const flushed = queue.flush(3);
            expect(flushed.length).toBe(1);
            expect(flushed[0].type).toBe('MOVE');
        });
    });

    describe('pause and resume', () => {
        it('pause stops playback', () => {
            log.record(0, { type: 'A' });
            log.record(1, { type: 'B' });
            log.record(2, { type: 'C' });

            player.start();
            player.tick(); // tick 0
            player.pause();
            expect(player.isPlaying()).toBe(false);

            const result = player.tick();
            expect(result.commandsEnqueued).toBe(0);
            expect(player.getCurrentTick()).toBe(1); // didn't advance
        });

        it('resume continues from paused position', () => {
            log.record(0, { type: 'A' });
            log.record(1, { type: 'B' });

            player.start();
            player.tick(); // tick 0
            player.pause();
            player.resume();
            expect(player.isPlaying()).toBe(true);

            const result = player.tick(); // tick 1
            expect(result.tick).toBe(1);
            expect(result.commandsEnqueued).toBe(1);
        });
    });

    describe('seeking', () => {
        it('seekToTick changes current position', () => {
            log.record(0, { type: 'A' });
            log.record(5, { type: 'B' });
            log.record(10, { type: 'C' });

            player.seekToTick(5);
            expect(player.getCurrentTick()).toBe(5);

            player.start();
            // start resets to 0, so seek after start
            player.seekToTick(5);
            expect(player.getCurrentTick()).toBe(5);
        });

        it('seekToTick clamps to 0 for negative values', () => {
            player.seekToTick(-5);
            expect(player.getCurrentTick()).toBe(0);
        });
    });

    describe('speed', () => {
        it('default speed is 1', () => {
            expect(player.getSpeed()).toBe(1);
        });

        it('setSpeed changes speed', () => {
            player.setSpeed(2);
            expect(player.getSpeed()).toBe(2);
            player.setSpeed(0.5);
            expect(player.getSpeed()).toBe(0.5);
        });
    });

    describe('getTotalTicks', () => {
        it('returns 0 for empty log', () => {
            expect(player.getTotalTicks()).toBe(0);
        });

        it('returns maxTick + 1', () => {
            log.record(0, { type: 'A' });
            log.record(9, { type: 'B' });
            expect(player.getTotalTicks()).toBe(10);
        });
    });

    describe('determinism', () => {
        it('two replays of same log produce same enqueue order', () => {
            log.record(0, { type: 'MOVE', x: 10 });
            log.record(0, { type: 'SELECT', unitId: 1 });
            log.record(1, { type: 'MOVE', x: 20 });
            log.record(2, { type: 'DESELECT' });
            log.record(2, { type: 'MOVE', x: 30 });

            function runReplay() {
                resetEntityIdCounter();
                const q = new CommandQueue();
                const p = new ReplayPlayer(log, q);
                const results = [];
                p.start();
                while (p.isPlaying()) {
                    const r = p.tick();
                    if (r.commandsEnqueued > 0) {
                        const flushed = q.flush(r.tick);
                        results.push({
                            tick: r.tick,
                            types: flushed.map(c => c.type),
                            seqs: flushed.map(c => c.seq)
                        });
                    } else {
                        q.flush(r.tick);
                    }
                }
                return results;
            }

            const run1 = runReplay();
            const run2 = runReplay();
            expect(run1).toEqual(run2);
        });
    });
});
