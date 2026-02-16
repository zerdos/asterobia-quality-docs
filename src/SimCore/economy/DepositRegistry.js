/**
 * DepositRegistry - Resource deposit tracking for the economy system
 *
 * Manages terrain-anchored resource deposits (e.g. MATERA).
 * Deposits must be discovered by a player before they become visible/usable.
 * Depletion reduces amount; deposits with amount <= 0 are exhausted.
 *
 * NO Three.js or rendering dependencies.
 */

import { nextEntityId } from '../runtime/IdGenerator.js';

/**
 * Compute squared distance between two 3D points (avoids sqrt for comparisons)
 * @param {{x:number,y:number,z:number}} a
 * @param {{x:number,y:number,z:number}} b
 * @returns {number}
 */
function distSq(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    return dx * dx + dy * dy + dz * dz;
}

export class DepositRegistry {
    constructor() {
        /** @type {Map<string, Object>} */
        this._deposits = new Map();
    }

    /**
     * Add a new deposit
     * @param {Object} data
     * @param {string} [data.id] - Auto-generated if omitted
     * @param {{x:number,y:number,z:number}} data.position
     * @param {string} [data.resourceType='MATERA']
     * @param {number} data.amount - Current resource amount
     * @param {number} [data.maxAmount] - Defaults to amount
     * @returns {Object} The created deposit
     */
    addDeposit(data) {
        const deposit = {
            id: data.id || `deposit-${nextEntityId()}`,
            position: { ...data.position },
            resourceType: data.resourceType || 'MATERA',
            amount: data.amount,
            maxAmount: data.maxAmount ?? data.amount,
            discoveredBy: new Set(data.discoveredBy || [])
        };
        this._deposits.set(deposit.id, deposit);
        return deposit;
    }

    /**
     * Get a deposit by ID
     * @param {string} id
     * @returns {Object|undefined}
     */
    getDeposit(id) {
        return this._deposits.get(id);
    }

    /**
     * Get all deposits within a radius of a position
     * @param {{x:number,y:number,z:number}} pos
     * @param {number} radius
     * @returns {Object[]}
     */
    getDepositsNear(pos, radius) {
        const rSq = radius * radius;
        const results = [];
        for (const deposit of this._deposits.values()) {
            if (distSq(pos, deposit.position) <= rSq) {
                results.push(deposit);
            }
        }
        return results;
    }

    /**
     * Mark a deposit as discovered by a player
     * @param {string} id - Deposit ID
     * @param {string} playerId
     * @returns {boolean} true if newly discovered, false if already known
     */
    discoverDeposit(id, playerId) {
        const deposit = this._deposits.get(id);
        if (!deposit) return false;
        if (deposit.discoveredBy.has(playerId)) return false;
        deposit.discoveredBy.add(playerId);
        return true;
    }

    /**
     * Remove resources from a deposit
     * @param {string} id - Deposit ID
     * @param {number} amount - Amount to deplete
     * @returns {number} Actual amount depleted (may be less if deposit is nearly empty)
     */
    depleteDeposit(id, amount) {
        const deposit = this._deposits.get(id);
        if (!deposit || deposit.amount <= 0) return 0;
        const actual = Math.min(amount, deposit.amount);
        deposit.amount -= actual;
        return actual;
    }

    /**
     * Get all deposits discovered by a specific player
     * @param {string} playerId
     * @returns {Object[]}
     */
    getAllDiscoveredBy(playerId) {
        const results = [];
        for (const deposit of this._deposits.values()) {
            if (deposit.discoveredBy.has(playerId)) {
                results.push(deposit);
            }
        }
        return results;
    }

    /**
     * Get total number of deposits
     * @returns {number}
     */
    get size() {
        return this._deposits.size;
    }

    /**
     * Serialize all deposits to a plain object (safe for JSON)
     * @returns {Object[]}
     */
    serialize() {
        const out = [];
        for (const d of this._deposits.values()) {
            out.push({
                id: d.id,
                position: { ...d.position },
                resourceType: d.resourceType,
                amount: d.amount,
                maxAmount: d.maxAmount,
                discoveredBy: Array.from(d.discoveredBy)
            });
        }
        return out;
    }

    /**
     * Restore a DepositRegistry from serialized data
     * @param {Object[]} data - Array of serialized deposits
     * @returns {DepositRegistry}
     */
    static deserialize(data) {
        const registry = new DepositRegistry();
        for (const d of data) {
            registry._deposits.set(d.id, {
                id: d.id,
                position: { ...d.position },
                resourceType: d.resourceType,
                amount: d.amount,
                maxAmount: d.maxAmount,
                discoveredBy: new Set(d.discoveredBy || [])
            });
        }
        return registry;
    }
}
