/**
 * MessageTypes - Multiplayer message type definitions and factory functions.
 *
 * All messages follow: { type, senderId, tick, payload }
 * No Date.now() — tick-based timestamps only.
 */

/** @enum {string} */
export const MESSAGE_TYPES = Object.freeze({
    HELLO:          'HELLO',
    HOST_ANNOUNCE:  'HOST_ANNOUNCE',
    JOIN_REQ:       'JOIN_REQ',
    JOIN_ACK:       'JOIN_ACK',
    INPUT_CMD:      'INPUT_CMD',
    CMD_BATCH:      'CMD_BATCH',
    SNAPSHOT:       'SNAPSHOT',
    RESYNC_REQ:     'RESYNC_REQ',
    RESYNC_ACK:     'RESYNC_ACK',
    PING:           'PING',
    PONG:           'PONG'
});

const VALID_TYPES = new Set(Object.values(MESSAGE_TYPES));

/** @param {string} type @param {number} senderId @param {number} tick @param {Object} payload */
function makeMessage(type, senderId, tick, payload) {
    return { type, senderId, tick, payload };
}

/** @param {number} playerId @param {number} [tick=0] */
export function createHelloMessage(playerId, tick = 0) {
    return makeMessage(MESSAGE_TYPES.HELLO, playerId, tick, {});
}

/** @param {number} hostId @param {number} sessionId @param {number} [tick=0] */
export function createHostAnnounceMessage(hostId, sessionId, tick = 0) {
    return makeMessage(MESSAGE_TYPES.HOST_ANNOUNCE, hostId, tick, { sessionId });
}

/** @param {number} playerId @param {number} sessionId @param {number} [tick=0] */
export function createJoinReqMessage(playerId, sessionId, tick = 0) {
    return makeMessage(MESSAGE_TYPES.JOIN_REQ, playerId, tick, { sessionId });
}

/** @param {number} hostId @param {number} playerId @param {boolean} accepted @param {number} [tick=0] */
export function createJoinAckMessage(hostId, playerId, accepted, tick = 0) {
    return makeMessage(MESSAGE_TYPES.JOIN_ACK, hostId, tick, { playerId, accepted });
}

/** @param {number} senderId @param {Object} command @param {number} [tick=0] */
export function createInputCmdMessage(senderId, command, tick = 0) {
    return makeMessage(MESSAGE_TYPES.INPUT_CMD, senderId, tick, { command });
}

/** @param {number} senderId @param {Array} commands @param {number} [tick=0] */
export function createCmdBatchMessage(senderId, commands, tick = 0) {
    return makeMessage(MESSAGE_TYPES.CMD_BATCH, senderId, tick, { commands });
}

/** @param {number} senderId @param {Object} state @param {number} [tick=0] */
export function createSnapshotMessage(senderId, state, tick = 0) {
    return makeMessage(MESSAGE_TYPES.SNAPSHOT, senderId, tick, { state });
}

/** @param {number} playerId @param {number} fromTick @param {number} [tick=0] */
export function createResyncReqMessage(playerId, fromTick, tick = 0) {
    return makeMessage(MESSAGE_TYPES.RESYNC_REQ, playerId, tick, { fromTick });
}

/** @param {number} hostId @param {Object} state @param {number} atTick @param {number} [tick=0] */
export function createResyncAckMessage(hostId, state, atTick, tick = 0) {
    return makeMessage(MESSAGE_TYPES.RESYNC_ACK, hostId, tick, { state, atTick });
}

/** @param {number} senderId @param {number} [tick=0] */
export function createPingMessage(senderId, tick = 0) {
    return makeMessage(MESSAGE_TYPES.PING, senderId, tick, {});
}

/** @param {number} senderId @param {number} pingTick @param {number} [tick=0] */
export function createPongMessage(senderId, pingTick, tick = 0) {
    return makeMessage(MESSAGE_TYPES.PONG, senderId, tick, { pingTick });
}

/**
 * Validate a message object.
 * @param {Object} msg
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateMessage(msg) {
    const errors = [];
    if (!msg || typeof msg !== 'object') {
        return { valid: false, errors: ['Message must be a non-null object'] };
    }
    if (!VALID_TYPES.has(msg.type)) {
        errors.push('Invalid message type: ' + msg.type);
    }
    if (typeof msg.senderId !== 'number' || !Number.isInteger(msg.senderId)) {
        errors.push('senderId must be an integer');
    }
    if (typeof msg.tick !== 'number' || !Number.isInteger(msg.tick) || msg.tick < 0) {
        errors.push('tick must be a non-negative integer');
    }
    if (msg.payload === undefined || msg.payload === null || typeof msg.payload !== 'object') {
        errors.push('payload must be a non-null object');
    }
    return { valid: errors.length === 0, errors };
}
