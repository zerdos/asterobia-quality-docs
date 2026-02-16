/**
 * SessionState - Multiplayer session container.
 * Tracks players, status, and supports serialization.
 *
 * No Date.now() — uses tick-based timestamps.
 */

/** @enum {string} */
export const SESSION_STATUS = Object.freeze({
    LOBBY:   'LOBBY',
    PLAYING: 'PLAYING',
    ENDED:   'ENDED'
});

const VALID_STATUSES = new Set(Object.values(SESSION_STATUS));

export class SessionState {
    /**
     * @param {number} sessionId - Deterministic ID from IdGenerator
     * @param {number} hostId
     * @param {number} createdAtTick
     */
    constructor(sessionId, hostId, createdAtTick) {
        this.sessionId = sessionId;
        this.hostId = hostId;
        this.createdAtTick = createdAtTick;
        /** @type {Map<number, {id: number, name: string}>} */
        this.players = new Map();
        /** @type {string} */
        this.status = SESSION_STATUS.LOBBY;
    }

    /**
     * @param {number} id
     * @param {string} name
     */
    addPlayer(id, name) {
        this.players.set(id, { id, name });
    }

    /** @param {number} id */
    removePlayer(id) {
        this.players.delete(id);
    }

    /**
     * @param {number} id
     * @returns {{id: number, name: string}|undefined}
     */
    getPlayer(id) {
        return this.players.get(id);
    }

    /** @returns {Array<{id: number, name: string}>} */
    getAllPlayers() {
        return Array.from(this.players.values());
    }

    /**
     * @param {string} status - Must be a SESSION_STATUS value
     * @throws {Error} if status is invalid
     */
    setStatus(status) {
        if (!VALID_STATUSES.has(status)) {
            throw new Error('Invalid session status: ' + status);
        }
        this.status = status;
    }

    /** @returns {Object} Serializable plain object */
    serialize() {
        return {
            sessionId: this.sessionId,
            hostId: this.hostId,
            createdAtTick: this.createdAtTick,
            status: this.status,
            players: this.getAllPlayers()
        };
    }

    /**
     * Reconstruct a SessionState from serialized data.
     * @param {Object} data
     * @returns {SessionState}
     */
    static deserialize(data) {
        const session = new SessionState(data.sessionId, data.hostId, data.createdAtTick);
        session.status = data.status;
        for (const p of data.players) {
            session.addPlayer(p.id, p.name);
        }
        return session;
    }
}
