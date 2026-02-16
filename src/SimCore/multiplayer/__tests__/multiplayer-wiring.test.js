/**
 * Multiplayer Wiring Integration Tests
 *
 * Tests the end-to-end flow: SessionManager → InputRouter → CommandQueue
 * and SnapshotManager broadcast/receive cycle.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { SessionManager } from '../SessionManager.js';
import { InputRouter } from '../InputRouter.js';
import { SnapshotManager } from '../SnapshotManager.js';
import { RoleManager, NETWORK_ROLE } from '../NetworkRole.js';
import { CommandQueue } from '../../runtime/CommandQueue.js';
import { EventBus } from '../../runtime/EventBus.js';
import { LocalTransport } from '../../transport/index.js';
import { MESSAGE_TYPES } from '../MessageTypes.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

/** Create a full multiplayer stack for testing */
function createStack() {
    const eventBus = new EventBus();
    const roleManager = new RoleManager();
    const transport = new LocalTransport();
    const queue = new CommandQueue();
    const session = new SessionManager(transport, eventBus, roleManager);
    const router = new InputRouter(session, queue, transport);
    const snapshots = new SnapshotManager();
    return { eventBus, roleManager, transport, queue, session, router, snapshots };
}

describe('Offline mode (default)', () => {
    it('role starts as OFFLINE', () => {
        const { roleManager } = createStack();
        expect(roleManager.getRole()).toBe(NETWORK_ROLE.OFFLINE);
    });

    it('routeCommand in OFFLINE enqueues locally', () => {
        const { router, queue } = createStack();
        router.routeCommand({ type: 'MOVE', x: 10 });
        const cmds = queue.flush(0);
        expect(cmds).toHaveLength(1);
        expect(cmds[0].type).toBe('MOVE');
    });

    it('broadcastBatch does nothing in OFFLINE', () => {
        const { router } = createStack();
        router.routeCommand({ type: 'MOVE', x: 10 });
        expect(router.broadcastBatch(1)).toBe(0);
    });
});

describe('Host flow', () => {
    it('hostSession sets role to HOST', () => {
        const { session, roleManager } = createStack();
        session.hostSession(1, 'Host', 0);
        expect(roleManager.getRole()).toBe(NETWORK_ROLE.HOST);
    });

    it('host routeCommand enqueues + buffers for broadcast', () => {
        const { session, router, queue } = createStack();
        session.hostSession(1, 'Host', 0);

        router.routeCommand({ type: 'SELECT', unitId: 1 }, 0);
        expect(queue.flush(0)).toHaveLength(1);
        expect(router.pendingBatchCount).toBe(1);
    });

    it('broadcastBatch sends buffered commands and clears buffer', () => {
        const { session, router, transport } = createStack();
        session.hostSession(1, 'Host', 0);

        const sent = [];
        transport.send = (msg) => sent.push(msg);

        router.routeCommand({ type: 'MOVE', x: 5 }, 1);
        router.routeCommand({ type: 'MOVE', x: 10 }, 1);

        const count = router.broadcastBatch(1);
        expect(count).toBe(2);
        expect(router.pendingBatchCount).toBe(0);
        expect(sent.length).toBeGreaterThanOrEqual(1);
    });

    it('host receives guest INPUT_CMD and enqueues it', () => {
        const { session, router, queue } = createStack();
        session.hostSession(1, 'Host', 0);

        router.handleInputCmd({
            type: MESSAGE_TYPES.INPUT_CMD,
            senderId: 2,
            tick: 1,
            payload: { command: { type: 'MOVE', x: 99 } }
        });

        const cmds = queue.flush(0);
        expect(cmds).toHaveLength(1);
        expect(cmds[0].x).toBe(99);
    });
});

describe('Guest flow', () => {
    it('guest routeCommand sends to host, does NOT enqueue locally', () => {
        const { session, router, queue, transport, roleManager } = createStack();

        // Simulate guest joining
        roleManager.setRole(NETWORK_ROLE.GUEST);

        // Mock session
        const mockSession = { players: new Map([[1, { id: 1 }]]) };
        session.getSession = () => mockSession;

        const sent = [];
        transport.send = (msg) => sent.push(msg);

        router.routeCommand({ type: 'MOVE', x: 42 }, 1);

        // Should NOT be in local queue
        const cmds = queue.flush(0);
        expect(cmds).toHaveLength(0);
        // Should have sent a message
        expect(sent).toHaveLength(1);
        expect(sent[0].type).toBe(MESSAGE_TYPES.INPUT_CMD);
    });

    it('guest receives CMD_BATCH and enqueues all commands', () => {
        const { session, router, queue, roleManager } = createStack();
        roleManager.setRole(NETWORK_ROLE.GUEST);

        router.handleCmdBatch({
            type: MESSAGE_TYPES.CMD_BATCH,
            senderId: 1,
            tick: 5,
            payload: { commands: [
                { type: 'MOVE', x: 1 },
                { type: 'SELECT', unitId: 2 }
            ]}
        });

        const cmds = queue.flush(0);
        expect(cmds).toHaveLength(2);
        expect(cmds[0].x).toBe(1);
        expect(cmds[1].unitId).toBe(2);
    });
});

describe('Snapshot sync', () => {
    it('host creates snapshot with serialization function', () => {
        const { snapshots } = createStack();
        const state = { units: [{ id: 'u1', x: 10 }] };
        const snap = snapshots.createSnapshot(() => state, 60);

        expect(snap.tick).toBe(60);
        expect(snap.state).toEqual(state);
    });

    it('host broadcasts snapshot via transport', () => {
        const { snapshots, transport } = createStack();
        const sent = [];
        transport.send = (msg) => sent.push(msg);

        const snap = snapshots.createSnapshot(() => ({ test: true }), 120);
        snapshots.broadcastSnapshot(transport, snap, 1);

        expect(sent).toHaveLength(1);
        expect(sent[0].type).toBe(MESSAGE_TYPES.SNAPSHOT);
    });

    it('guest applies received snapshot', () => {
        const { snapshots } = createStack();
        let applied = null;

        const result = snapshots.handleSnapshot({
            type: MESSAGE_TYPES.SNAPSHOT,
            senderId: 1,
            tick: 60,
            payload: { state: { units: [] }, snapshotTick: 60 }
        }, (state) => { applied = state; });

        expect(result).toBe(60);
        expect(applied).toEqual({ units: [] });
    });

    it('guest ignores old snapshot (tick <= last)', () => {
        const { snapshots } = createStack();

        // Apply first snapshot
        snapshots.handleSnapshot({
            type: MESSAGE_TYPES.SNAPSHOT,
            senderId: 1,
            tick: 60,
            payload: { state: { v: 1 }, snapshotTick: 60 }
        }, () => {});

        // Try to apply older snapshot
        let called = false;
        const result = snapshots.handleSnapshot({
            type: MESSAGE_TYPES.SNAPSHOT,
            senderId: 1,
            tick: 30,
            payload: { state: { v: 2 }, snapshotTick: 30 }
        }, () => { called = true; });

        expect(result).toBe(-1);
        expect(called).toBe(false);
    });
});

describe('Feature flag', () => {
    it('multiplayer disabled by default — OFFLINE role preserved', () => {
        const { roleManager } = createStack();
        expect(roleManager.isOffline()).toBe(true);
    });

    it('disconnect resets to OFFLINE', () => {
        const { session, roleManager } = createStack();
        session.hostSession(1, 'Host', 0);
        expect(roleManager.isHost()).toBe(true);
        session.disconnect();
        expect(roleManager.isOffline()).toBe(true);
    });
});

describe('Full host-guest cycle simulation', () => {
    it('host sends commands that guest receives via batch', () => {
        // Create host stack
        const host = createStack();
        host.session.hostSession(1, 'Host', 0);

        // Create guest stack
        const guest = createStack();
        guest.roleManager.setRole(NETWORK_ROLE.GUEST);

        // Host routes a command
        host.router.routeCommand({ type: 'MOVE', unitId: 'u1', x: 50 }, 1);

        // Host broadcasts
        const sentByHost = [];
        host.transport.send = (msg) => sentByHost.push(msg);
        host.router.broadcastBatch(1);

        // Guest receives the batch
        expect(sentByHost).toHaveLength(1);
        guest.router.handleCmdBatch(sentByHost[0]);

        // Guest should have the command in queue
        const guestCmds = guest.queue.flush(0);
        expect(guestCmds).toHaveLength(1);
        expect(guestCmds[0].unitId).toBe('u1');
        expect(guestCmds[0].x).toBe(50);
    });
});
