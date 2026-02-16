/**
 * DesignManager - Blueprint CRUD and validation
 *
 * Manages per-player blueprint collections in the GRFDTRDPU pipeline.
 * Validates allocations: sum must equal 100% (1.0), minimum 25% per
 * included feature.
 *
 * Emits: BLUEPRINT_CREATED, BLUEPRINT_UPDATED, BLUEPRINT_DELETED
 *
 * NO Three.js or rendering dependencies.
 * NO Math.random() — uses deterministic IdGenerator.
 */

import { EventBus } from '../runtime/EventBus.js';
import { TypeBlueprint } from '../domain/TypeBlueprint.js';

/** Minimum allocation per included feature (25%) */
const MIN_ALLOCATION = 0.25;

/** Allocation sum tolerance for floating point */
const SUM_TOLERANCE = 0.01;

/** @enum {string} */
export const DesignEvents = {
    BLUEPRINT_CREATED: 'BLUEPRINT_CREATED',
    BLUEPRINT_UPDATED: 'BLUEPRINT_UPDATED',
    BLUEPRINT_DELETED: 'BLUEPRINT_DELETED'
};

export class DesignManager {
    /**
     * @param {EventBus} eventBus - EventBus instance for emitting events
     */
    constructor(eventBus) {
        /** @type {EventBus} */
        this._eventBus = eventBus;

        /** @type {Map<string, TypeBlueprint>} */
        this._blueprints = new Map();
    }

    /**
     * Validate blueprint allocation data
     * @param {Object} data - Blueprint data with allocations
     * @param {Object<string, number>} data.allocations - Feature allocations (sum to 1.0)
     * @returns {{ valid: boolean, errors: string[] }}
     */
    validateBlueprint(data) {
        const errors = [];
        const allocs = data.allocations;

        if (!allocs || typeof allocs !== 'object') {
            errors.push('allocations is required and must be an object');
            return { valid: false, errors };
        }

        const entries = Object.entries(allocs).filter(([_, v]) => v > 0);

        if (entries.length === 0) {
            errors.push('At least one feature must be allocated');
            return { valid: false, errors };
        }

        // Check minimum per feature
        for (const [featureId, pct] of entries) {
            if (pct < MIN_ALLOCATION) {
                errors.push(`${featureId}: ${(pct * 100).toFixed(0)}% is below minimum ${(MIN_ALLOCATION * 100).toFixed(0)}%`);
            }
        }

        // Check sum equals 1.0
        const sum = entries.reduce((s, [_, v]) => s + v, 0);
        if (Math.abs(sum - 1.0) > SUM_TOLERANCE) {
            errors.push(`Allocations sum to ${(sum * 100).toFixed(0)}%, must be 100%`);
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    /**
     * Create a new blueprint for a player
     * @param {string} playerId - Owner player ID
     * @param {Object} data - Blueprint data
     * @param {string} data.name - Display name
     * @param {number} [data.designPct=100] - Design percentage
     * @param {Object<string, number>} data.allocations - Feature allocations
     * @param {Object} [data.subAllocations] - Sub-allocations
     * @param {Object} [data.metadata] - Extra metadata
     * @returns {{ blueprint: TypeBlueprint|null, errors: string[] }}
     */
    createBlueprint(playerId, data) {
        const validation = this.validateBlueprint(data);
        if (!validation.valid) {
            return { blueprint: null, errors: validation.errors };
        }

        const blueprint = new TypeBlueprint({
            ownerId: playerId,
            name: data.name || 'Unnamed Type',
            designPct: data.designPct ?? 100,
            allocations: { ...data.allocations },
            subAllocations: data.subAllocations ? JSON.parse(JSON.stringify(data.subAllocations)) : {},
            metadata: data.metadata ? { ...data.metadata } : {}
        });

        this._blueprints.set(blueprint.id, blueprint);

        this._eventBus.emit(DesignEvents.BLUEPRINT_CREATED, {
            blueprint: blueprint.serialize(),
            playerId
        });

        return { blueprint, errors: [] };
    }

    /**
     * Update an existing blueprint
     * @param {string} id - Blueprint ID
     * @param {Object} changes - Fields to update
     * @param {string} [changes.name] - New name
     * @param {number} [changes.designPct] - New design percentage
     * @param {Object<string, number>} [changes.allocations] - New allocations (re-validated)
     * @param {Object} [changes.subAllocations] - New sub-allocations
     * @returns {{ blueprint: TypeBlueprint|null, errors: string[] }}
     */
    updateBlueprint(id, changes) {
        const blueprint = this._blueprints.get(id);
        if (!blueprint) {
            return { blueprint: null, errors: [`Blueprint not found: ${id}`] };
        }

        // If allocations are changing, validate them
        if (changes.allocations) {
            const validation = this.validateBlueprint({ allocations: changes.allocations });
            if (!validation.valid) {
                return { blueprint: null, errors: validation.errors };
            }
            blueprint.allocations = { ...changes.allocations };
        }

        if (changes.name !== undefined) {
            blueprint.name = changes.name;
        }

        if (changes.designPct !== undefined) {
            blueprint.designPct = changes.designPct;
        }

        if (changes.subAllocations !== undefined) {
            blueprint.subAllocations = JSON.parse(JSON.stringify(changes.subAllocations));
        }

        blueprint.touch();

        this._eventBus.emit(DesignEvents.BLUEPRINT_UPDATED, {
            blueprint: blueprint.serialize()
        });

        return { blueprint, errors: [] };
    }

    /**
     * Delete a blueprint
     * @param {string} id - Blueprint ID
     * @returns {boolean} true if deleted
     */
    deleteBlueprint(id) {
        const blueprint = this._blueprints.get(id);
        if (!blueprint) return false;

        this._blueprints.delete(id);

        this._eventBus.emit(DesignEvents.BLUEPRINT_DELETED, {
            blueprintId: id,
            playerId: blueprint.ownerId
        });

        return true;
    }

    /**
     * Get a blueprint by ID
     * @param {string} id
     * @returns {TypeBlueprint|undefined}
     */
    getBlueprint(id) {
        return this._blueprints.get(id);
    }

    /**
     * Get all blueprints for a player
     * @param {string} playerId
     * @returns {TypeBlueprint[]}
     */
    getPlayerBlueprints(playerId) {
        const results = [];
        for (const bp of this._blueprints.values()) {
            if (bp.ownerId === playerId) {
                results.push(bp);
            }
        }
        return results;
    }

    /**
     * Get total number of blueprints
     * @returns {number}
     */
    get size() {
        return this._blueprints.size;
    }

    /**
     * Serialize all blueprints
     * @returns {Object[]}
     */
    serialize() {
        const out = [];
        for (const bp of this._blueprints.values()) {
            out.push(bp.serialize());
        }
        return out;
    }

    /**
     * Restore a DesignManager from serialized data
     * @param {Object[]} data
     * @param {EventBus} eventBus
     * @returns {DesignManager}
     */
    static deserialize(data, eventBus) {
        const manager = new DesignManager(eventBus);
        for (const d of data) {
            const bp = TypeBlueprint.deserialize(d);
            manager._blueprints.set(bp.id, bp);
        }
        return manager;
    }
}
