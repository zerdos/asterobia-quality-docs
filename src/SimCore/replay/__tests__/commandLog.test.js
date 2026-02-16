import { describe, it, expect, beforeEach } from 'vitest';
import { CommandLog } from '../CommandLog.js';

describe('CommandLog', () => {
    let log;

    beforeEach(() => {
        log = new CommandLog();
    });

    describe('recording', () => {
        it('starts empty', () => {
            expect(log.size()).toBe(0);
            expect(log.getEntries()).toEqual([]);
        });

        it('records a command with tick', () => {
            log.record(5, { type: 'MOVE', x: 10 });
            expect(log.size()).toBe(1);
            const entries = log.getEntries();
            expect(entries[0].tick).toBe(5);
            expect(entries[0].command.type).toBe('MOVE');
            expect(entries[0].command.x).toBe(10);
        });

        it('records multiple commands at different ticks', () => {
            log.record(1, { type: 'SELECT', unitId: 1 });
            log.record(3, { type: 'MOVE', x: 10 });
            log.record(3, { type: 'MOVE', x: 20 });
            log.record(5, { type: 'DESELECT' });
            expect(log.size()).toBe(4);
        });

        it('deep copies commands to prevent mutation', () => {
            const cmd = { type: 'MOVE', x: 10 };
            log.record(1, cmd);
            cmd.x = 999;
            expect(log.getEntries()[0].command.x).toBe(10);
        });
    });

    describe('getEntriesForTick', () => {
        it('returns entries for a specific tick', () => {
            log.record(1, { type: 'A' });
            log.record(2, { type: 'B' });
            log.record(2, { type: 'C' });
            log.record(3, { type: 'D' });

            const tick2 = log.getEntriesForTick(2);
            expect(tick2.length).toBe(2);
            expect(tick2[0].command.type).toBe('B');
            expect(tick2[1].command.type).toBe('C');
        });

        it('returns empty array for tick with no commands', () => {
            log.record(1, { type: 'A' });
            expect(log.getEntriesForTick(99)).toEqual([]);
        });
    });

    describe('getMaxTick', () => {
        it('returns -1 for empty log', () => {
            expect(log.getMaxTick()).toBe(-1);
        });

        it('returns the highest tick recorded', () => {
            log.record(5, { type: 'A' });
            log.record(2, { type: 'B' });
            log.record(10, { type: 'C' });
            log.record(1, { type: 'D' });
            expect(log.getMaxTick()).toBe(10);
        });
    });

    describe('clear', () => {
        it('removes all entries', () => {
            log.record(1, { type: 'A' });
            log.record(2, { type: 'B' });
            expect(log.size()).toBe(2);
            log.clear();
            expect(log.size()).toBe(0);
            expect(log.getEntries()).toEqual([]);
        });
    });

    describe('serialization', () => {
        it('serialize produces a versioned plain object', () => {
            log.record(1, { type: 'MOVE', x: 10 });
            log.record(3, { type: 'SELECT', unitId: 5 });

            const data = log.serialize();
            expect(data.version).toBe(1);
            expect(data.entries.length).toBe(2);
            expect(data.entries[0].tick).toBe(1);
            expect(data.entries[0].command.type).toBe('MOVE');
            expect(data.entries[1].tick).toBe(3);
            expect(data.entries[1].command.type).toBe('SELECT');
        });

        it('deserialize reconstructs from plain object', () => {
            log.record(1, { type: 'MOVE', x: 10 });
            log.record(5, { type: 'SELECT', unitId: 3 });

            const data = log.serialize();
            const restored = CommandLog.deserialize(data);

            expect(restored.size()).toBe(2);
            expect(restored.getEntries()[0].tick).toBe(1);
            expect(restored.getEntries()[0].command.type).toBe('MOVE');
            expect(restored.getEntries()[1].tick).toBe(5);
        });

        it('serialize/deserialize roundtrip preserves data', () => {
            for (let i = 0; i < 50; i++) {
                log.record(i, { type: 'CMD', seq: i, value: i * 3 });
            }

            const data = log.serialize();
            const jsonStr = JSON.stringify(data);
            const restored = CommandLog.deserialize(JSON.parse(jsonStr));

            expect(restored.size()).toBe(50);
            const originalEntries = log.getEntries();
            const restoredEntries = restored.getEntries();

            for (let i = 0; i < 50; i++) {
                expect(restoredEntries[i].tick).toBe(originalEntries[i].tick);
                expect(restoredEntries[i].command.type).toBe(originalEntries[i].command.type);
                expect(restoredEntries[i].command.seq).toBe(originalEntries[i].command.seq);
                expect(restoredEntries[i].command.value).toBe(originalEntries[i].command.value);
            }
        });

        it('deserialize handles null/undefined gracefully', () => {
            const log1 = CommandLog.deserialize(null);
            expect(log1.size()).toBe(0);

            const log2 = CommandLog.deserialize(undefined);
            expect(log2.size()).toBe(0);

            const log3 = CommandLog.deserialize({});
            expect(log3.size()).toBe(0);
        });

        it('serialized data is independent of source log', () => {
            log.record(1, { type: 'A' });
            const data = log.serialize();
            log.record(2, { type: 'B' });

            const restored = CommandLog.deserialize(data);
            expect(restored.size()).toBe(1);
        });
    });
});
