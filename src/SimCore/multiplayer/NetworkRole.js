/**
 * NetworkRole - Role management for multiplayer sessions.
 */

/** @enum {string} */
export const NETWORK_ROLE = Object.freeze({
    OFFLINE: 'OFFLINE',
    HOST:    'HOST',
    GUEST:   'GUEST'
});

const VALID_ROLES = new Set(Object.values(NETWORK_ROLE));

export class RoleManager {
    constructor() {
        /** @type {string} */
        this._role = NETWORK_ROLE.OFFLINE;
    }

    /** @returns {string} */
    getRole() { return this._role; }

    /**
     * @param {string} role - Must be a valid NETWORK_ROLE value
     * @throws {Error} if role is invalid
     */
    setRole(role) {
        if (!VALID_ROLES.has(role)) {
            throw new Error('Invalid network role: ' + role);
        }
        this._role = role;
    }

    /** @returns {boolean} */
    isHost() { return this._role === NETWORK_ROLE.HOST; }

    /** @returns {boolean} */
    isGuest() { return this._role === NETWORK_ROLE.GUEST; }

    /** @returns {boolean} */
    isOffline() { return this._role === NETWORK_ROLE.OFFLINE; }
}
