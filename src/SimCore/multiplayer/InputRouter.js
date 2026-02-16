/**
 * InputRouter - Routes commands based on network role.
 *
 * HOST: executes locally + broadcasts CMD_BATCH to guests.
 * GUEST: sends INPUT_CMD to host (does NOT execute locally).
 * OFFLINE: executes locally (normal single-player).
 *
 * No Math.random(), no Date.now().
 */
import { NETWORK_ROLE } from './NetworkRole.js';
import { createInputCmdMessage, createCmdBatchMessage, MESSAGE_TYPES } from './MessageTypes.js';

export class InputRouter {
    /**
     * @param {import('./SessionManager.js').SessionManager} sessionManager
     * @param {import('../runtime/CommandQueue.js').CommandQueue} commandQueue
     * @param {import('../transport/ITransport.js').TransportBase} transport
     */
    constructor(sessionManager, commandQueue, transport) {
        this._sessionManager = sessionManager;
        this._commandQueue = commandQueue;
        this._transport = transport;
        /** @type {Array<Object>} Pending commands for next batch (host only) */
        this._batchBuffer = [];
    }

    /**
     * Route a command based on current network role.
     * @param {Object} command
     * @param {number} [tick=0]
     */
    routeCommand(command, tick = 0) {
        const role = this._sessionManager.getRole();

        switch (role) {
            case NETWORK_ROLE.OFFLINE:
                // Single-player: execute locally
                this._commandQueue.enqueue(command);
                break;

            case NETWORK_ROLE.HOST:
                // Host: execute locally + buffer for broadcast
                this._commandQueue.enqueue(command);
                this._batchBuffer.push(command);
                break;

            case NETWORK_ROLE.GUEST: {
                // Guest: send to host, do NOT execute locally
                const session = this._sessionManager.getSession();
                const playerId = session ? session.players.values().next().value?.id : 0;
                const msg = createInputCmdMessage(playerId, command, tick);
                this._transport.send(msg);
                break;
            }
        }
    }

    /**
     * Host receives a guest's INPUT_CMD and adds to batch buffer.
     * @param {Object} message
     */
    handleInputCmd(message) {
        if (this._sessionManager.getRole() !== NETWORK_ROLE.HOST) return;
        if (message.type !== MESSAGE_TYPES.INPUT_CMD) return;

        const command = message.payload.command;
        if (command) {
            this._commandQueue.enqueue(command);
            this._batchBuffer.push(command);
        }
    }

    /**
     * Host broadcasts buffered commands as CMD_BATCH to all guests.
     * Called at end of each sim tick by host.
     * @param {number} tick
     * @returns {number} Number of commands in batch
     */
    broadcastBatch(tick) {
        if (this._sessionManager.getRole() !== NETWORK_ROLE.HOST) return 0;
        if (this._batchBuffer.length === 0) return 0;

        const session = this._sessionManager.getSession();
        const hostId = session ? session.hostId : 0;
        const commands = this._batchBuffer.slice();
        this._batchBuffer = [];

        const msg = createCmdBatchMessage(hostId, commands, tick);
        this._transport.send(msg);
        return commands.length;
    }

    /**
     * Guest receives CMD_BATCH from host and enqueues all commands.
     * @param {Object} message
     */
    handleCmdBatch(message) {
        if (this._sessionManager.getRole() !== NETWORK_ROLE.GUEST) return;
        if (message.type !== MESSAGE_TYPES.CMD_BATCH) return;

        const commands = message.payload.commands;
        if (Array.isArray(commands)) {
            for (const cmd of commands) {
                this._commandQueue.enqueue(cmd);
            }
        }
    }

    /** @returns {number} Number of commands buffered for next batch */
    get pendingBatchCount() {
        return this._batchBuffer.length;
    }

    /** Clear the batch buffer without sending. */
    clearBatch() {
        this._batchBuffer = [];
    }
}
