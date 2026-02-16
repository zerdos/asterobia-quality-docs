/**
 * SessionManager - Central multiplayer session coordinator.
 *
 * Manages host/guest flows: hosting sessions, discovering sessions,
 * join request/ack handshake, message routing.
 *
 * Dependencies: Transport (for message delivery), EventBus (for session events),
 * RoleManager (for role tracking), SessionState (for session data).
 *
 * No Date.now(), no Math.random(). Uses tick-based IDs.
 */
import { MESSAGE_TYPES, createHostAnnounceMessage, createJoinReqMessage,
    createJoinAckMessage, createHelloMessage, validateMessage } from './MessageTypes.js';
import { NETWORK_ROLE } from './NetworkRole.js';
import { SessionState, SESSION_STATUS } from './SessionState.js';

/** Events emitted by SessionManager via EventBus */
export const SESSION_EVENTS = Object.freeze({
    SESSION_CREATED:  'session:created',
    PLAYER_JOINED:    'session:playerJoined',
    PLAYER_LEFT:      'session:playerLeft',
    JOIN_ACCEPTED:    'session:joinAccepted',
    JOIN_REJECTED:    'session:joinRejected',
    SESSION_DISCOVERED: 'session:discovered',
    DISCONNECTED:     'session:disconnected'
});

export class SessionManager {
    /**
     * @param {import('../transport/ITransport.js').TransportBase} transport
     * @param {import('../runtime/EventBus.js').EventBus} eventBus
     * @param {import('./NetworkRole.js').RoleManager} roleManager
     */
    constructor(transport, eventBus, roleManager) {
        this._transport = transport;
        this._eventBus = eventBus;
        this._roleManager = roleManager;
        /** @type {SessionState|null} */
        this._session = null;
        /** @type {number} */
        this._localPlayerId = 0;
        /** @type {string} */
        this._localPlayerName = '';
        /** @type {Map<number, {sessionId: number, hostId: number, hostName: string}>} */
        this._discoveredSessions = new Map();
        /** @type {number} */
        this._nextId = 1;

        // Wire transport receive to message router
        this._transport.onReceive = (msg) => this.handleMessage(msg);
    }

    /** Deterministic ID generation (no Math.random/Date.now). */
    _generateId() {
        return this._nextId++;
    }

    // === Host Flow ===

    /**
     * Create and host a new session.
     * @param {number} playerId
     * @param {string} playerName
     * @param {number} [tick=0]
     * @returns {SessionState}
     */
    hostSession(playerId, playerName, tick = 0) {
        const sessionId = this._generateId();
        this._localPlayerId = playerId;
        this._localPlayerName = playerName;
        this._roleManager.setRole(NETWORK_ROLE.HOST);

        this._session = new SessionState(sessionId, playerId, tick);
        this._session.addPlayer(playerId, playerName);

        // Broadcast HOST_ANNOUNCE
        const announce = createHostAnnounceMessage(playerId, sessionId, tick);
        this._transport.send(announce);

        this._eventBus.emit(SESSION_EVENTS.SESSION_CREATED, {
            sessionId, hostId: playerId, hostName: playerName
        });

        return this._session;
    }

    /**
     * Handle an incoming JOIN_REQ (host only).
     * @param {Object} message
     */
    handleJoinRequest(message) {
        if (!this._roleManager.isHost() || !this._session) return;
        if (this._session.status !== SESSION_STATUS.LOBBY) {
            // Reject if not in lobby
            const ack = createJoinAckMessage(
                this._localPlayerId, message.senderId, false, message.tick
            );
            this._transport.send(ack);
            return;
        }

        const playerId = message.senderId;
        const playerName = message.payload.playerName || 'Player' + playerId;
        this._session.addPlayer(playerId, playerName);

        // Send JOIN_ACK (accepted)
        const ack = createJoinAckMessage(this._localPlayerId, playerId, true, message.tick);
        ack.payload.sessionId = this._session.sessionId;
        ack.payload.players = this._session.getAllPlayers();
        this._transport.send(ack);

        this._eventBus.emit(SESSION_EVENTS.PLAYER_JOINED, { playerId, playerName });
    }

    // === Guest Flow ===

    /**
     * Get list of discovered sessions.
     * @returns {Array<{sessionId: number, hostId: number, hostName: string}>}
     */
    discoverSessions() {
        return Array.from(this._discoveredSessions.values());
    }

    /**
     * Send a join request to a session.
     * @param {number} sessionId
     * @param {number} playerId
     * @param {string} playerName
     * @param {number} [tick=0]
     */
    joinSession(sessionId, playerId, playerName, tick = 0) {
        this._localPlayerId = playerId;
        this._localPlayerName = playerName;

        const msg = createJoinReqMessage(playerId, sessionId, tick);
        msg.payload.playerName = playerName;
        this._transport.send(msg);
    }

    /**
     * Handle an incoming JOIN_ACK (guest only).
     * @param {Object} message
     */
    handleJoinAck(message) {
        const payload = message.payload;
        if (payload.playerId !== this._localPlayerId) return;

        if (payload.accepted) {
            this._roleManager.setRole(NETWORK_ROLE.GUEST);
            this._session = new SessionState(
                payload.sessionId, message.senderId, message.tick
            );
            // Populate players from ack
            if (payload.players) {
                for (const p of payload.players) {
                    this._session.addPlayer(p.id, p.name);
                }
            }
            this._eventBus.emit(SESSION_EVENTS.JOIN_ACCEPTED, {
                sessionId: payload.sessionId, hostId: message.senderId
            });
        } else {
            this._eventBus.emit(SESSION_EVENTS.JOIN_REJECTED, {
                playerId: this._localPlayerId, reason: 'rejected'
            });
        }
    }

    // === Shared ===

    /** @returns {SessionState|null} */
    getSession() { return this._session; }

    /** @returns {string} */
    getRole() { return this._roleManager.getRole(); }

    /**
     * Route an incoming message by type.
     * @param {Object} message
     */
    handleMessage(message) {
        const result = validateMessage(message);
        if (!result.valid) return;

        switch (message.type) {
            case MESSAGE_TYPES.HOST_ANNOUNCE:
                this._discoveredSessions.set(message.payload.sessionId, {
                    sessionId: message.payload.sessionId,
                    hostId: message.senderId,
                    hostName: 'Host' + message.senderId
                });
                this._eventBus.emit(SESSION_EVENTS.SESSION_DISCOVERED, {
                    sessionId: message.payload.sessionId,
                    hostId: message.senderId
                });
                break;
            case MESSAGE_TYPES.JOIN_REQ:
                this.handleJoinRequest(message);
                break;
            case MESSAGE_TYPES.JOIN_ACK:
                this.handleJoinAck(message);
                break;
            default:
                // Forward unhandled types to eventBus for other systems
                this._eventBus.emit('session:message', message);
                break;
        }
    }

    /** Disconnect and clean up. */
    disconnect() {
        if (this._session) {
            this._eventBus.emit(SESSION_EVENTS.DISCONNECTED, {
                sessionId: this._session.sessionId,
                playerId: this._localPlayerId
            });
        }
        this._session = null;
        this._roleManager.setRole(NETWORK_ROLE.OFFLINE);
        this._discoveredSessions.clear();
        this._transport.onReceive = null;
    }

    /** @returns {Object} Serializable state */
    serialize() {
        return {
            localPlayerId: this._localPlayerId,
            localPlayerName: this._localPlayerName,
            role: this._roleManager.getRole(),
            session: this._session ? this._session.serialize() : null,
            nextId: this._nextId
        };
    }
}
