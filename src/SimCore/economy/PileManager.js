/**
 * PileManager - Resource pile tracking for the economy system
 *
 * Piles are temporary resource stacks on the ground, created when
 * miners extract from deposits or when transport units drop cargo.
 * They have a max capacity and can be added to / removed from.
 *
 * NO Three.js or rendering dependencies.
 */

import { nextEntityId } from '../runtime/IdGenerator.js';

/**
 * Compute squared distance between two 3D points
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

export class PileManager {
    constructor() {
        /** @type {Map<string, Object>} */
        this._piles = new Map();
    }

    /**
     * Create a new resource pile
     * @param {Object} data
     * @param {string} [data.id] - Auto-generated if omitted
     * @param {{x:number,y:number,z:number}} data.position
     * @param {string} [data.resourceType='MATERA']
     * @param {number} [data.amount=0] - Starting amount
     * @param {number} [data.maxAmount=100] - Capacity
     * @param {number} [data.createdAtTick=0] - Sim tick when created
     * @returns {Object} The created pile
     */
    createPile(data) {
        const pile = {
            id: data.id || `pile-${nextEntityId()}`,
            position: { ...data.position },
            resourceType: data.resourceType || 'MATERA',
            amount: data.amount ?? 0,
            maxAmount: data.maxAmount ?? 100,
            createdAtTick: data.createdAtTick ?? 0
        };
        this._piles.set(pile.id, pile);
        return pile;
    }

    /**
     * Get a pile by ID
     * @param {string} id
     * @returns {Object|undefined}
     */
    getPile(id) {
        return this._piles.get(id);
    }

    /**
     * Add resources to a pile (clamped to maxAmount)
     * @param {string} id
     * @param {number} amount
     * @returns {number} Actual amount added (may be less if pile is near full)
     */
    addToPile(id, amount) {
        const pile = this._piles.get(id);
        if (!pile) return 0;
        const space = pile.maxAmount - pile.amount;
        const actual = Math.min(amount, space);
        pile.amount += actual;
        return actual;
    }

    /**
     * Remove resources from a pile
     * @param {string} id
     * @param {number} amount
     * @returns {number} Actual amount removed (may be less if pile has less)
     */
    removeFromPile(id, amount) {
        const pile = this._piles.get(id);
        if (!pile || pile.amount <= 0) return 0;
        const actual = Math.min(amount, pile.amount);
        pile.amount -= actual;
        return actual;
    }

    /**
     * Get all piles within a radius of a position
     * @param {{x:number,y:number,z:number}} pos
     * @param {number} radius
     * @returns {Object[]}
     */
    getPilesNear(pos, radius) {
        const rSq = radius * radius;
        const results = [];
        for (const pile of this._piles.values()) {
            if (distSq(pos, pile.position) <= rSq) {
                results.push(pile);
            }
        }
        return results;
    }

    /**
     * Remove a pile entirely
     * @param {string} id
     * @returns {boolean} true if pile existed and was removed
     */
    removePile(id) {
        return this._piles.delete(id);
    }

    /**
     * Get total number of piles
     * @returns {number}
     */
    get size() {
        return this._piles.size;
    }

    /**
     * Serialize all piles to a plain array (safe for JSON)
     * @returns {Object[]}
     */
    serialize() {
        const out = [];
        for (const p of this._piles.values()) {
            out.push({
                id: p.id,
                position: { ...p.position },
                resourceType: p.resourceType,
                amount: p.amount,
                maxAmount: p.maxAmount,
                createdAtTick: p.createdAtTick
            });
        }
        return out;
    }

    /**
     * Restore a PileManager from serialized data
     * @param {Object[]} data
     * @returns {PileManager}
     */
    static deserialize(data) {
        const manager = new PileManager();
        for (const p of data) {
            manager._piles.set(p.id, {
                id: p.id,
                position: { ...p.position },
                resourceType: p.resourceType,
                amount: p.amount,
                maxAmount: p.maxAmount,
                createdAtTick: p.createdAtTick
            });
        }
        return manager;
    }
}
