/**
 * SnapshotManager - Manages state snapshots for multiplayer sync.
 *
 * Creates, applies, and broadcasts game state snapshots.
 * Snapshots include tick number for ordering.
 *
 * No Math.random(), no Date.now().
 */
import { createSnapshotMessage, MESSAGE_TYPES } from './MessageTypes.js';

export class SnapshotManager {
    constructor() {
        /** @type {Object|null} Most recently received/created snapshot */
        this._lastSnapshot = null;
    }

    /**
     * Create a snapshot from a state serialization function.
     * @param {Function} serializeFn - Function that returns serialized game state (e.g. serializeState(game))
     * @param {number} tick - Current simulation tick
     * @returns {{tick: number, state: Object, createdAt: number}}
     */
    createSnapshot(serializeFn, tick) {
        const state = serializeFn();
        const snapshot = { tick, state, createdAt: tick };
        this._lastSnapshot = snapshot;
        return snapshot;
    }

    /**
     * Apply a snapshot by calling a restore function with the state data.
     * @param {{tick: number, state: Object}} snapshot
     * @param {Function} applyFn - Function that applies state (receives state object)
     * @returns {number} The tick the snapshot was taken at
     */
    applySnapshot(snapshot, applyFn) {
        if (!snapshot || !snapshot.state) return -1;
        applyFn(snapshot.state);
        this._lastSnapshot = snapshot;
        return snapshot.tick;
    }

    /**
     * Broadcast a snapshot via transport as a SNAPSHOT message.
     * @param {import('../transport/ITransport.js').TransportBase} transport
     * @param {{tick: number, state: Object}} snapshot
     * @param {number} senderId
     */
    broadcastSnapshot(transport, snapshot, senderId) {
        const msg = createSnapshotMessage(senderId, snapshot.state, snapshot.tick);
        msg.payload.snapshotTick = snapshot.tick;
        transport.send(msg);
    }

    /**
     * Handle a received SNAPSHOT message (guest side).
     * @param {Object} message
     * @param {Function} applyFn - Function that applies state
     * @returns {number} The tick of the applied snapshot, or -1 if not applied
     */
    handleSnapshot(message, applyFn) {
        if (message.type !== MESSAGE_TYPES.SNAPSHOT) return -1;

        const snapshot = {
            tick: message.payload.snapshotTick ?? message.tick,
            state: message.payload.state
        };

        // Only apply if newer than last snapshot
        if (this._lastSnapshot && snapshot.tick <= this._lastSnapshot.tick) {
            return -1;
        }

        return this.applySnapshot(snapshot, applyFn);
    }

    /** @returns {{tick: number, state: Object}|null} */
    getLastSnapshot() {
        return this._lastSnapshot;
    }

    /** Clear stored snapshot. */
    clear() {
        this._lastSnapshot = null;
    }
}
