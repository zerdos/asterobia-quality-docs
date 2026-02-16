import { describe, it, expect, beforeEach } from 'vitest';
import { SessionManager, SESSION_EVENTS } from '../SessionManager.js';
import { RoleManager, NETWORK_ROLE } from '../NetworkRole.js';
import { SESSION_STATUS } from '../SessionState.js';
import { MESSAGE_TYPES, createPingMessage } from '../MessageTypes.js';
import { EventBus } from '../../runtime/EventBus.js';
import { LocalTransport } from '../../transport/LocalTransport.js';

/**
 * Create a pair of connected transports.
 * When hostTransport.send() is called, it delivers to guestTransport.onReceive and vice versa.
 */
function createLinkedTransports() {
    const hostTransport = new LocalTransport();
    const guestTransport = new LocalTransport();

    // Override send to cross-deliver
    const origHostSend = hostTransport.send.bind(hostTransport);
    const origGuestSend = guestTransport.send.bind(guestTransport);

    hostTransport.send = (msg) => {
        hostTransport._messagesSent++;
        if (guestTransport.onReceive) guestTransport._deliverReceived(msg);
    };
    guestTransport.send = (msg) => {
        guestTransport._messagesSent++;
        if (hostTransport.onReceive) hostTransport._deliverReceived(msg);
    };

    hostTransport.connect();
    guestTransport.connect();

    return { hostTransport, guestTransport };
}

describe('SessionManager', () => {
    let hostTransport, guestTransport;
    let hostBus, guestBus;
    let hostRole, guestRole;
    let hostMgr, guestMgr;

    beforeEach(() => {
        const linked = createLinkedTransports();
        hostTransport = linked.hostTransport;
        guestTransport = linked.guestTransport;

        hostBus = new EventBus();
        guestBus = new EventBus();
        hostRole = new RoleManager();
        guestRole = new RoleManager();

        hostMgr = new SessionManager(hostTransport, hostBus, hostRole);
        guestMgr = new SessionManager(guestTransport, guestBus, guestRole);
    });

    describe('Host flow', () => {
        it('creates a session with host as first player', () => {
            const session = hostMgr.hostSession(1, 'HostPlayer', 0);
            expect(session).toBeDefined();
            expect(session.hostId).toBe(1);
            expect(session.status).toBe(SESSION_STATUS.LOBBY);
            expect(session.getPlayer(1)).toEqual({ id: 1, name: 'HostPlayer' });
            expect(session.getAllPlayers()).toHaveLength(1);
        });

        it('sets role to HOST', () => {
            hostMgr.hostSession(1, 'HostPlayer');
            expect(hostMgr.getRole()).toBe(NETWORK_ROLE.HOST);
            expect(hostRole.isHost()).toBe(true);
        });

        it('emits SESSION_CREATED event', () => {
            let emitted = null;
            hostBus.on(SESSION_EVENTS.SESSION_CREATED, (data) => { emitted = data; });
            hostMgr.hostSession(1, 'HostPlayer');
            expect(emitted).toBeDefined();
            expect(emitted.hostId).toBe(1);
            expect(emitted.hostName).toBe('HostPlayer');
        });

        it('broadcasts HOST_ANNOUNCE via transport', () => {
            // Guest should discover the host announce
            let discovered = null;
            guestBus.on(SESSION_EVENTS.SESSION_DISCOVERED, (data) => { discovered = data; });

            hostMgr.hostSession(1, 'HostPlayer', 5);
            expect(discovered).toBeDefined();
            expect(discovered.hostId).toBe(1);
        });
    });

    describe('Guest discovery', () => {
        it('discovers sessions from HOST_ANNOUNCE messages', () => {
            hostMgr.hostSession(1, 'HostPlayer');
            const sessions = guestMgr.discoverSessions();
            expect(sessions).toHaveLength(1);
            expect(sessions[0].hostId).toBe(1);
        });

        it('discovers multiple sessions', () => {
            // Simulate two HOST_ANNOUNCE messages with different session IDs
            // by hosting from two separate managers with distinct IDs
            const hostBus2 = new EventBus();
            const hostRole2 = new RoleManager();
            const host2Transport = new LocalTransport();
            host2Transport.send = (msg) => {
                host2Transport._messagesSent++;
                if (guestTransport.onReceive) guestTransport._deliverReceived(msg);
            };
            host2Transport.connect();
            const hostMgr2 = new SessionManager(host2Transport, hostBus2, hostRole2);
            // Offset the second manager's ID counter to avoid collision
            hostMgr2._nextId = 100;

            hostMgr.hostSession(1, 'Host1');
            hostMgr2.hostSession(2, 'Host2');

            const sessions = guestMgr.discoverSessions();
            expect(sessions).toHaveLength(2);
            const hostIds = sessions.map(s => s.hostId).sort();
            expect(hostIds).toEqual([1, 2]);
        });
    });

    describe('Join request/ack flow', () => {
        it('guest sends JOIN_REQ, host accepts, guest gets session', () => {
            hostMgr.hostSession(1, 'HostPlayer', 0);
            const session = hostMgr.getSession();

            // Guest joins
            let joinAccepted = null;
            guestBus.on(SESSION_EVENTS.JOIN_ACCEPTED, (data) => { joinAccepted = data; });

            guestMgr.joinSession(session.sessionId, 2, 'GuestPlayer', 0);

            // Guest should be accepted
            expect(joinAccepted).toBeDefined();
            expect(joinAccepted.hostId).toBe(1);
            expect(guestMgr.getRole()).toBe(NETWORK_ROLE.GUEST);

            // Guest session should have both players
            const guestSession = guestMgr.getSession();
            expect(guestSession).toBeDefined();
            expect(guestSession.getAllPlayers()).toHaveLength(2);

            // Host session should also have both players
            expect(session.getAllPlayers()).toHaveLength(2);
            expect(session.getPlayer(2).name).toBe('GuestPlayer');
        });

        it('host emits PLAYER_JOINED on accept', () => {
            hostMgr.hostSession(1, 'HostPlayer');
            let playerJoined = null;
            hostBus.on(SESSION_EVENTS.PLAYER_JOINED, (data) => { playerJoined = data; });

            guestMgr.joinSession(hostMgr.getSession().sessionId, 2, 'Guest1');

            expect(playerJoined).toBeDefined();
            expect(playerJoined.playerId).toBe(2);
            expect(playerJoined.playerName).toBe('Guest1');
        });

        it('rejects join when session is PLAYING', () => {
            hostMgr.hostSession(1, 'HostPlayer');
            hostMgr.getSession().setStatus(SESSION_STATUS.PLAYING);

            let rejected = null;
            guestBus.on(SESSION_EVENTS.JOIN_REJECTED, (data) => { rejected = data; });

            guestMgr.joinSession(hostMgr.getSession().sessionId, 2, 'LateGuest');

            expect(rejected).toBeDefined();
            expect(guestMgr.getSession()).toBeNull();
        });
    });

    describe('Multiple players join', () => {
        it('three players join successfully', () => {
            hostMgr.hostSession(1, 'Host');

            // Guest 1
            const guestBus1 = new EventBus();
            const guestRole1 = new RoleManager();
            const gt1 = new LocalTransport();
            gt1.send = (msg) => { gt1._messagesSent++; if (hostTransport.onReceive) hostTransport._deliverReceived(msg); };
            // Wire host responses back to guest1
            const origHostSend = hostTransport.send;
            const guestMgrs = [];
            // Use a broadcast approach: host sends to all guests
            const guestTransports = [guestTransport];

            guestMgr.joinSession(hostMgr.getSession().sessionId, 2, 'Guest1');

            // Create guest 2 with direct wiring
            const g2Bus = new EventBus();
            const g2Role = new RoleManager();
            const g2Transport = new LocalTransport();
            g2Transport.connect();
            g2Transport.send = (msg) => {
                g2Transport._messagesSent++;
                if (hostTransport.onReceive) hostTransport._deliverReceived(msg);
            };
            // Rewire host to also deliver to g2
            const prevHostSend = hostTransport.send;
            hostTransport.send = (msg) => {
                hostTransport._messagesSent++;
                if (guestTransport.onReceive) guestTransport._deliverReceived(msg);
                if (g2Transport.onReceive) g2Transport._deliverReceived(msg);
            };
            const g2Mgr = new SessionManager(g2Transport, g2Bus, g2Role);
            g2Mgr.joinSession(hostMgr.getSession().sessionId, 3, 'Guest2');

            // Host should have 3 players
            expect(hostMgr.getSession().getAllPlayers()).toHaveLength(3);
            expect(hostMgr.getSession().getPlayer(3).name).toBe('Guest2');
        });
    });

    describe('Message routing', () => {
        it('routes HOST_ANNOUNCE to discovery', () => {
            let discovered = false;
            guestBus.on(SESSION_EVENTS.SESSION_DISCOVERED, () => { discovered = true; });
            hostMgr.hostSession(1, 'Host');
            expect(discovered).toBe(true);
        });

        it('ignores invalid messages', () => {
            // Should not throw
            hostMgr.handleMessage(null);
            hostMgr.handleMessage({ type: 'INVALID' });
            hostMgr.handleMessage({ type: 'HELLO', senderId: 'bad', tick: -1 });
        });

        it('forwards unhandled message types to eventBus', () => {
            let forwarded = null;
            hostBus.on('session:message', (msg) => { forwarded = msg; });
            hostMgr.hostSession(1, 'Host');

            const ping = createPingMessage(2, 10);
            hostMgr.handleMessage(ping);

            expect(forwarded).toBeDefined();
            expect(forwarded.type).toBe(MESSAGE_TYPES.PING);
        });
    });

    describe('Disconnect', () => {
        it('clears session and resets role to OFFLINE', () => {
            hostMgr.hostSession(1, 'Host');
            expect(hostMgr.getSession()).not.toBeNull();

            let disconnectEvent = null;
            hostBus.on(SESSION_EVENTS.DISCONNECTED, (data) => { disconnectEvent = data; });

            hostMgr.disconnect();

            expect(hostMgr.getSession()).toBeNull();
            expect(hostMgr.getRole()).toBe(NETWORK_ROLE.OFFLINE);
            expect(disconnectEvent).toBeDefined();
            expect(disconnectEvent.playerId).toBe(1);
        });

        it('clears discovered sessions', () => {
            hostMgr.hostSession(1, 'Host');
            expect(guestMgr.discoverSessions()).toHaveLength(1);

            guestMgr.disconnect();
            expect(guestMgr.discoverSessions()).toHaveLength(0);
        });
    });

    describe('Serialization', () => {
        it('serializes session state', () => {
            hostMgr.hostSession(1, 'Host');
            const data = hostMgr.serialize();
            expect(data.localPlayerId).toBe(1);
            expect(data.localPlayerName).toBe('Host');
            expect(data.role).toBe(NETWORK_ROLE.HOST);
            expect(data.session).toBeDefined();
            expect(data.session.hostId).toBe(1);
            expect(data.nextId).toBeGreaterThan(0);
        });

        it('serializes null session when disconnected', () => {
            const data = hostMgr.serialize();
            expect(data.session).toBeNull();
            expect(data.role).toBe(NETWORK_ROLE.OFFLINE);
        });
    });
});
