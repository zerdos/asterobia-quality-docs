import { describe, it, expect, beforeEach } from 'vitest';
import { InputRouter } from '../InputRouter.js';
import { SessionManager } from '../SessionManager.js';
import { RoleManager, NETWORK_ROLE } from '../NetworkRole.js';
import { MESSAGE_TYPES } from '../MessageTypes.js';
import { EventBus } from '../../runtime/EventBus.js';
import { CommandQueue } from '../../runtime/CommandQueue.js';
import { LocalTransport } from '../../transport/LocalTransport.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

/** Create linked host/guest transport pair */
function createLinkedTransports() {
    const hostT = new LocalTransport();
    const guestT = new LocalTransport();
    hostT.send = (msg) => { hostT._messagesSent++; if (guestT.onReceive) guestT._deliverReceived(msg); };
    guestT.send = (msg) => { guestT._messagesSent++; if (hostT.onReceive) hostT._deliverReceived(msg); };
    hostT.connect();
    guestT.connect();
    return { hostT, guestT };
}

describe('InputRouter', () => {
    let hostT, guestT;
    let hostMgr, guestMgr;
    let hostQueue, guestQueue;
    let hostRouter, guestRouter;

    beforeEach(() => {
        resetEntityIdCounter();
        const linked = createLinkedTransports();
        hostT = linked.hostT;
        guestT = linked.guestT;

        const hostBus = new EventBus();
        const guestBus = new EventBus();
        const hostRole = new RoleManager();
        const guestRole = new RoleManager();

        hostMgr = new SessionManager(hostT, hostBus, hostRole);
        guestMgr = new SessionManager(guestT, guestBus, guestRole);

        hostQueue = new CommandQueue();
        guestQueue = new CommandQueue();

        hostRouter = new InputRouter(hostMgr, hostQueue, hostT);
        guestRouter = new InputRouter(guestMgr, guestQueue, guestT);
    });

    describe('OFFLINE mode', () => {
        it('enqueues command locally', () => {
            const cmd = { type: 'MOVE', x: 10, y: 20 };
            hostRouter.routeCommand(cmd, 0);
            expect(hostQueue.pendingCount).toBe(1);
        });

        it('does not send via transport', () => {
            const sent = [];
            const origSend = hostT.send;
            hostT.send = (msg) => { sent.push(msg); origSend(msg); };

            hostRouter.routeCommand({ type: 'MOVE' }, 0);
            expect(sent).toHaveLength(0);
        });
    });

    describe('HOST mode', () => {
        beforeEach(() => {
            hostMgr.hostSession(1, 'Host', 0);
        });

        it('enqueues command locally AND buffers for batch', () => {
            hostRouter.routeCommand({ type: 'MOVE', x: 5 }, 0);
            expect(hostQueue.pendingCount).toBe(1);
            expect(hostRouter.pendingBatchCount).toBe(1);
        });

        it('broadcastBatch sends CMD_BATCH and clears buffer', () => {
            const received = [];
            guestT.onReceive = (msg) => received.push(msg);

            hostRouter.routeCommand({ type: 'MOVE' }, 0);
            hostRouter.routeCommand({ type: 'STOP' }, 0);
            const count = hostRouter.broadcastBatch(10);

            expect(count).toBe(2);
            expect(hostRouter.pendingBatchCount).toBe(0);
            expect(received).toHaveLength(1);
            expect(received[0].type).toBe(MESSAGE_TYPES.CMD_BATCH);
            expect(received[0].payload.commands).toHaveLength(2);
        });

        it('broadcastBatch returns 0 when buffer is empty', () => {
            expect(hostRouter.broadcastBatch(0)).toBe(0);
        });

        it('handleInputCmd enqueues guest command and buffers it', () => {
            const msg = {
                type: MESSAGE_TYPES.INPUT_CMD,
                senderId: 2,
                tick: 5,
                payload: { command: { type: 'MOVE', x: 99 } }
            };
            hostRouter.handleInputCmd(msg);
            expect(hostQueue.pendingCount).toBe(1);
            expect(hostRouter.pendingBatchCount).toBe(1);
        });
    });

    describe('GUEST mode', () => {
        beforeEach(() => {
            hostMgr.hostSession(1, 'Host', 0);
            guestMgr.joinSession(hostMgr.getSession().sessionId, 2, 'Guest', 0);
        });

        it('sends INPUT_CMD to host, does NOT enqueue locally', () => {
            const received = [];
            hostT.onReceive = (msg) => received.push(msg);

            guestRouter.routeCommand({ type: 'MOVE', x: 42 }, 5);

            expect(guestQueue.pendingCount).toBe(0);
            expect(received).toHaveLength(1);
            expect(received[0].type).toBe(MESSAGE_TYPES.INPUT_CMD);
            expect(received[0].payload.command.type).toBe('MOVE');
        });

        it('handleCmdBatch enqueues all commands from host', () => {
            const msg = {
                type: MESSAGE_TYPES.CMD_BATCH,
                senderId: 1,
                tick: 10,
                payload: {
                    commands: [
                        { type: 'MOVE', x: 1 },
                        { type: 'STOP' },
                        { type: 'MOVE', x: 2 }
                    ]
                }
            };
            guestRouter.handleCmdBatch(msg);
            expect(guestQueue.pendingCount).toBe(3);
        });

        it('handleCmdBatch ignores non-CMD_BATCH messages', () => {
            guestRouter.handleCmdBatch({
                type: MESSAGE_TYPES.PING, senderId: 1, tick: 0, payload: {}
            });
            expect(guestQueue.pendingCount).toBe(0);
        });
    });

    describe('Full host-guest CMD_BATCH flow', () => {
        it('host commands reach guest via batch', () => {
            hostMgr.hostSession(1, 'Host', 0);
            guestMgr.joinSession(hostMgr.getSession().sessionId, 2, 'Guest', 0);

            // Wire guest transport to guest router for CMD_BATCH
            guestT.onReceive = (msg) => {
                if (msg.type === MESSAGE_TYPES.CMD_BATCH) {
                    guestRouter.handleCmdBatch(msg);
                }
            };

            hostRouter.routeCommand({ type: 'MOVE', x: 10 }, 0);
            hostRouter.routeCommand({ type: 'MOVE', x: 20 }, 0);
            hostRouter.broadcastBatch(1);

            // Host has 2 commands locally
            expect(hostQueue.pendingCount).toBe(2);
            // Guest received 2 commands via batch
            expect(guestQueue.pendingCount).toBe(2);
        });
    });

    describe('clearBatch', () => {
        it('clears buffered commands without sending', () => {
            hostMgr.hostSession(1, 'Host');
            hostRouter.routeCommand({ type: 'MOVE' }, 0);
            expect(hostRouter.pendingBatchCount).toBe(1);

            hostRouter.clearBatch();
            expect(hostRouter.pendingBatchCount).toBe(0);
        });
    });
});
