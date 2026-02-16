import { describe, it, expect } from 'vitest';
import {
    MESSAGE_TYPES,
    createHelloMessage,
    createHostAnnounceMessage,
    createJoinReqMessage,
    createJoinAckMessage,
    createInputCmdMessage,
    createCmdBatchMessage,
    createSnapshotMessage,
    createResyncReqMessage,
    createResyncAckMessage,
    createPingMessage,
    createPongMessage,
    validateMessage
} from '../MessageTypes.js';
import { encode, decode } from '../MessageSerializer.js';

describe('MESSAGE_TYPES', () => {
    it('has exactly 11 message types', () => {
        expect(Object.keys(MESSAGE_TYPES)).toHaveLength(11);
    });

    it('is frozen', () => {
        expect(Object.isFrozen(MESSAGE_TYPES)).toBe(true);
    });
});

describe('Factory functions', () => {
    it('createHelloMessage', () => {
        const msg = createHelloMessage(1, 5);
        expect(msg).toEqual({ type: 'HELLO', senderId: 1, tick: 5, payload: {} });
    });

    it('createHostAnnounceMessage', () => {
        const msg = createHostAnnounceMessage(1, 42, 10);
        expect(msg.type).toBe('HOST_ANNOUNCE');
        expect(msg.senderId).toBe(1);
        expect(msg.tick).toBe(10);
        expect(msg.payload.sessionId).toBe(42);
    });

    it('createJoinReqMessage', () => {
        const msg = createJoinReqMessage(2, 42, 11);
        expect(msg.type).toBe('JOIN_REQ');
        expect(msg.payload.sessionId).toBe(42);
    });

    it('createJoinAckMessage', () => {
        const msg = createJoinAckMessage(1, 2, true, 12);
        expect(msg.type).toBe('JOIN_ACK');
        expect(msg.payload).toEqual({ playerId: 2, accepted: true });
    });

    it('createInputCmdMessage', () => {
        const cmd = { type: 'MOVE', targetX: 10 };
        const msg = createInputCmdMessage(2, cmd, 20);
        expect(msg.type).toBe('INPUT_CMD');
        expect(msg.payload.command).toEqual(cmd);
    });

    it('createCmdBatchMessage', () => {
        const cmds = [{ type: 'MOVE' }, { type: 'STOP' }];
        const msg = createCmdBatchMessage(1, cmds, 30);
        expect(msg.type).toBe('CMD_BATCH');
        expect(msg.payload.commands).toHaveLength(2);
    });

    it('createSnapshotMessage', () => {
        const state = { units: [], tick: 50 };
        const msg = createSnapshotMessage(1, state, 50);
        expect(msg.type).toBe('SNAPSHOT');
        expect(msg.payload.state).toEqual(state);
    });

    it('createResyncReqMessage', () => {
        const msg = createResyncReqMessage(2, 40, 55);
        expect(msg.type).toBe('RESYNC_REQ');
        expect(msg.payload.fromTick).toBe(40);
    });

    it('createResyncAckMessage', () => {
        const state = { units: [] };
        const msg = createResyncAckMessage(1, state, 55, 56);
        expect(msg.type).toBe('RESYNC_ACK');
        expect(msg.payload.state).toEqual(state);
        expect(msg.payload.atTick).toBe(55);
    });

    it('createPingMessage', () => {
        const msg = createPingMessage(2, 60);
        expect(msg.type).toBe('PING');
        expect(msg.payload).toEqual({});
    });

    it('createPongMessage', () => {
        const msg = createPongMessage(1, 60, 61);
        expect(msg.type).toBe('PONG');
        expect(msg.payload.pingTick).toBe(60);
    });

    it('all factories default tick to 0', () => {
        expect(createHelloMessage(1).tick).toBe(0);
        expect(createHostAnnounceMessage(1, 1).tick).toBe(0);
        expect(createJoinReqMessage(1, 1).tick).toBe(0);
        expect(createJoinAckMessage(1, 1, true).tick).toBe(0);
        expect(createInputCmdMessage(1, {}).tick).toBe(0);
        expect(createCmdBatchMessage(1, []).tick).toBe(0);
        expect(createSnapshotMessage(1, {}).tick).toBe(0);
        expect(createResyncReqMessage(1, 0).tick).toBe(0);
        expect(createResyncAckMessage(1, {}, 0).tick).toBe(0);
        expect(createPingMessage(1).tick).toBe(0);
        expect(createPongMessage(1, 0).tick).toBe(0);
    });
});

describe('validateMessage', () => {
    it('valid message passes', () => {
        const msg = createHelloMessage(1, 0);
        const result = validateMessage(msg);
        expect(result.valid).toBe(true);
        expect(result.errors).toHaveLength(0);
    });

    it('rejects null', () => {
        const result = validateMessage(null);
        expect(result.valid).toBe(false);
    });

    it('rejects invalid type', () => {
        const result = validateMessage({ type: 'INVALID', senderId: 1, tick: 0, payload: {} });
        expect(result.valid).toBe(false);
        expect(result.errors[0]).toContain('Invalid message type');
    });

    it('rejects non-integer senderId', () => {
        const result = validateMessage({ type: 'HELLO', senderId: 1.5, tick: 0, payload: {} });
        expect(result.valid).toBe(false);
    });

    it('rejects negative tick', () => {
        const result = validateMessage({ type: 'HELLO', senderId: 1, tick: -1, payload: {} });
        expect(result.valid).toBe(false);
    });

    it('rejects missing payload', () => {
        const result = validateMessage({ type: 'HELLO', senderId: 1, tick: 0 });
        expect(result.valid).toBe(false);
    });

    it('collects multiple errors', () => {
        const result = validateMessage({ type: 'BAD', senderId: 'x', tick: -1, payload: null });
        expect(result.errors.length).toBeGreaterThanOrEqual(3);
    });
});

describe('MessageSerializer', () => {
    it('encode → decode roundtrip', () => {
        const msg = createHostAnnounceMessage(1, 42, 10);
        const json = encode(msg);
        expect(typeof json).toBe('string');
        const decoded = decode(json);
        expect(decoded).toEqual(msg);
    });

    it('encode returns null for invalid message', () => {
        expect(encode({ type: 'BAD' })).toBeNull();
    });

    it('decode returns null for non-string', () => {
        expect(decode(123)).toBeNull();
    });

    it('decode returns null for malformed JSON', () => {
        expect(decode('not json {')).toBeNull();
    });

    it('decode returns null for valid JSON but invalid message', () => {
        expect(decode('{"type":"BAD"}')).toBeNull();
    });
});
