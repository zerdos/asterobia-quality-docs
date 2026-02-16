import { describe, it, expect } from 'vitest';
import { SessionState, SESSION_STATUS } from '../SessionState.js';
import { NETWORK_ROLE, RoleManager } from '../NetworkRole.js';

describe('SessionState', () => {
    it('initializes with correct defaults', () => {
        const session = new SessionState(1, 10, 0);
        expect(session.sessionId).toBe(1);
        expect(session.hostId).toBe(10);
        expect(session.createdAtTick).toBe(0);
        expect(session.status).toBe(SESSION_STATUS.LOBBY);
        expect(session.getAllPlayers()).toHaveLength(0);
    });

    it('adds and retrieves players', () => {
        const session = new SessionState(1, 10, 0);
        session.addPlayer(10, 'Host');
        session.addPlayer(20, 'Guest1');

        expect(session.getPlayer(10)).toEqual({ id: 10, name: 'Host' });
        expect(session.getPlayer(20)).toEqual({ id: 20, name: 'Guest1' });
        expect(session.getAllPlayers()).toHaveLength(2);
    });

    it('removes a player', () => {
        const session = new SessionState(1, 10, 0);
        session.addPlayer(10, 'Host');
        session.addPlayer(20, 'Guest1');
        session.removePlayer(20);

        expect(session.getPlayer(20)).toBeUndefined();
        expect(session.getAllPlayers()).toHaveLength(1);
    });

    it('getPlayer returns undefined for unknown id', () => {
        const session = new SessionState(1, 10, 0);
        expect(session.getPlayer(999)).toBeUndefined();
    });

    it('overwrites player with same id', () => {
        const session = new SessionState(1, 10, 0);
        session.addPlayer(10, 'OldName');
        session.addPlayer(10, 'NewName');

        expect(session.getPlayer(10).name).toBe('NewName');
        expect(session.getAllPlayers()).toHaveLength(1);
    });

    describe('status transitions', () => {
        it('transitions LOBBY → PLAYING → ENDED', () => {
            const session = new SessionState(1, 10, 0);
            expect(session.status).toBe('LOBBY');

            session.setStatus(SESSION_STATUS.PLAYING);
            expect(session.status).toBe('PLAYING');

            session.setStatus(SESSION_STATUS.ENDED);
            expect(session.status).toBe('ENDED');
        });

        it('throws on invalid status', () => {
            const session = new SessionState(1, 10, 0);
            expect(() => session.setStatus('INVALID')).toThrow('Invalid session status');
        });
    });

    describe('serialization', () => {
        it('serialize produces plain object', () => {
            const session = new SessionState(1, 10, 5);
            session.addPlayer(10, 'Host');
            session.addPlayer(20, 'Guest');
            session.setStatus(SESSION_STATUS.PLAYING);

            const data = session.serialize();
            expect(data.sessionId).toBe(1);
            expect(data.hostId).toBe(10);
            expect(data.createdAtTick).toBe(5);
            expect(data.status).toBe('PLAYING');
            expect(data.players).toHaveLength(2);
            expect(data.players[0]).toEqual({ id: 10, name: 'Host' });
        });

        it('serialize → deserialize roundtrip', () => {
            const original = new SessionState(1, 10, 5);
            original.addPlayer(10, 'Host');
            original.addPlayer(20, 'Guest');
            original.setStatus(SESSION_STATUS.PLAYING);

            const restored = SessionState.deserialize(original.serialize());
            expect(restored.sessionId).toBe(1);
            expect(restored.hostId).toBe(10);
            expect(restored.createdAtTick).toBe(5);
            expect(restored.status).toBe('PLAYING');
            expect(restored.getAllPlayers()).toEqual(original.getAllPlayers());
        });

        it('serialized form is JSON-safe', () => {
            const session = new SessionState(1, 10, 0);
            session.addPlayer(10, 'Host');
            const json = JSON.stringify(session.serialize());
            const parsed = JSON.parse(json);
            const restored = SessionState.deserialize(parsed);
            expect(restored.getPlayer(10).name).toBe('Host');
        });
    });
});

describe('SESSION_STATUS', () => {
    it('is frozen with 3 values', () => {
        expect(Object.isFrozen(SESSION_STATUS)).toBe(true);
        expect(Object.keys(SESSION_STATUS)).toHaveLength(3);
    });
});

describe('RoleManager', () => {
    it('starts OFFLINE', () => {
        const rm = new RoleManager();
        expect(rm.getRole()).toBe(NETWORK_ROLE.OFFLINE);
        expect(rm.isOffline()).toBe(true);
        expect(rm.isHost()).toBe(false);
        expect(rm.isGuest()).toBe(false);
    });

    it('set to HOST', () => {
        const rm = new RoleManager();
        rm.setRole(NETWORK_ROLE.HOST);
        expect(rm.isHost()).toBe(true);
        expect(rm.isOffline()).toBe(false);
    });

    it('set to GUEST', () => {
        const rm = new RoleManager();
        rm.setRole(NETWORK_ROLE.GUEST);
        expect(rm.isGuest()).toBe(true);
    });

    it('throws on invalid role', () => {
        const rm = new RoleManager();
        expect(() => rm.setRole('SPECTATOR')).toThrow('Invalid network role');
    });

    it('NETWORK_ROLE is frozen', () => {
        expect(Object.isFrozen(NETWORK_ROLE)).toBe(true);
    });
});
