import { describe, it, expect, beforeEach } from 'vitest';
import { SnapshotManager } from '../SnapshotManager.js';
import { MESSAGE_TYPES } from '../MessageTypes.js';
import { LocalTransport } from '../../transport/LocalTransport.js';

describe('SnapshotManager', () => {
    let mgr;

    beforeEach(() => {
        mgr = new SnapshotManager();
    });

    describe('createSnapshot', () => {
        it('creates a snapshot with tick and state', () => {
            const state = { units: [{ id: 1, x: 10 }], tickCount: 50 };
            const snapshot = mgr.createSnapshot(() => state, 50);

            expect(snapshot.tick).toBe(50);
            expect(snapshot.state).toEqual(state);
            expect(snapshot.createdAt).toBe(50);
        });

        it('stores as lastSnapshot', () => {
            mgr.createSnapshot(() => ({ a: 1 }), 10);
            expect(mgr.getLastSnapshot()).toBeDefined();
            expect(mgr.getLastSnapshot().tick).toBe(10);
        });
    });

    describe('applySnapshot', () => {
        it('calls applyFn with state data', () => {
            let applied = null;
            const snapshot = { tick: 20, state: { units: [], tickCount: 20 } };

            const tick = mgr.applySnapshot(snapshot, (state) => { applied = state; });

            expect(tick).toBe(20);
            expect(applied).toEqual(snapshot.state);
        });

        it('returns -1 for null snapshot', () => {
            expect(mgr.applySnapshot(null, () => {})).toBe(-1);
        });

        it('returns -1 for snapshot without state', () => {
            expect(mgr.applySnapshot({ tick: 5 }, () => {})).toBe(-1);
        });

        it('updates lastSnapshot', () => {
            const snapshot = { tick: 30, state: { x: 1 } };
            mgr.applySnapshot(snapshot, () => {});
            expect(mgr.getLastSnapshot().tick).toBe(30);
        });
    });

    describe('broadcastSnapshot', () => {
        it('sends SNAPSHOT message via transport', () => {
            const received = [];
            const transport = new LocalTransport();
            transport.connect();
            transport.onReceive = (msg) => received.push(msg);

            const snapshot = { tick: 40, state: { units: [{ id: 1 }] } };
            mgr.broadcastSnapshot(transport, snapshot, 1);

            expect(received).toHaveLength(1);
            expect(received[0].type).toBe(MESSAGE_TYPES.SNAPSHOT);
            expect(received[0].senderId).toBe(1);
            expect(received[0].payload.state).toEqual(snapshot.state);
            expect(received[0].payload.snapshotTick).toBe(40);
        });
    });

    describe('handleSnapshot', () => {
        it('applies a SNAPSHOT message and returns tick', () => {
            let applied = null;
            const msg = {
                type: MESSAGE_TYPES.SNAPSHOT,
                senderId: 1,
                tick: 50,
                payload: {
                    state: { units: [{ id: 1 }], tickCount: 50 },
                    snapshotTick: 50
                }
            };

            const tick = mgr.handleSnapshot(msg, (state) => { applied = state; });
            expect(tick).toBe(50);
            expect(applied).toEqual(msg.payload.state);
        });

        it('ignores non-SNAPSHOT messages', () => {
            const tick = mgr.handleSnapshot(
                { type: MESSAGE_TYPES.PING, senderId: 1, tick: 0, payload: {} },
                () => {}
            );
            expect(tick).toBe(-1);
        });

        it('ignores snapshots older than last applied', () => {
            // Apply tick 50 first
            mgr.handleSnapshot({
                type: MESSAGE_TYPES.SNAPSHOT, senderId: 1, tick: 50,
                payload: { state: { a: 1 }, snapshotTick: 50 }
            }, () => {});

            // Try to apply tick 40 (older)
            let applied = false;
            const tick = mgr.handleSnapshot({
                type: MESSAGE_TYPES.SNAPSHOT, senderId: 1, tick: 40,
                payload: { state: { a: 2 }, snapshotTick: 40 }
            }, () => { applied = true; });

            expect(tick).toBe(-1);
            expect(applied).toBe(false);
        });

        it('applies newer snapshot after older one', () => {
            mgr.handleSnapshot({
                type: MESSAGE_TYPES.SNAPSHOT, senderId: 1, tick: 10,
                payload: { state: { v: 1 }, snapshotTick: 10 }
            }, () => {});

            let applied = null;
            mgr.handleSnapshot({
                type: MESSAGE_TYPES.SNAPSHOT, senderId: 1, tick: 20,
                payload: { state: { v: 2 }, snapshotTick: 20 }
            }, (state) => { applied = state; });

            expect(applied).toEqual({ v: 2 });
            expect(mgr.getLastSnapshot().tick).toBe(20);
        });
    });

    describe('Create → broadcast → handle cycle', () => {
        it('full roundtrip: create, broadcast, receive, apply', () => {
            const transport = new LocalTransport();
            transport.connect();

            // Host creates snapshot
            const gameState = { units: [{ id: 1, hp: 100 }, { id: 2, hp: 50 }], tickCount: 100 };
            const snapshot = mgr.createSnapshot(() => gameState, 100);

            // Broadcast via transport
            const received = [];
            transport.onReceive = (msg) => received.push(msg);
            mgr.broadcastSnapshot(transport, snapshot, 1);

            // Guest receives and applies
            const guestMgr = new SnapshotManager();
            let guestState = null;
            const tick = guestMgr.handleSnapshot(received[0], (state) => { guestState = state; });

            expect(tick).toBe(100);
            expect(guestState).toEqual(gameState);
            expect(guestMgr.getLastSnapshot().tick).toBe(100);
        });
    });

    describe('clear', () => {
        it('clears lastSnapshot', () => {
            mgr.createSnapshot(() => ({ x: 1 }), 5);
            expect(mgr.getLastSnapshot()).not.toBeNull();
            mgr.clear();
            expect(mgr.getLastSnapshot()).toBeNull();
        });
    });
});
