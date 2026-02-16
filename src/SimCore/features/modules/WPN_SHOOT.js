/**
 * WPN_SHOOT Feature Module - Ranged Combat
 *
 * Fires at the closest hostile unit within weapon range each tick.
 * Uses TargetAcquisition for target selection, StatsEngine for
 * fire interval/power sub-stats, DamageModel for damage application,
 * and WreckState for kill transitions.
 *
 * Lane: WEAPON (mutually exclusive with other WEAPON features)
 *
 * NO Three.js or rendering dependencies.
 * NO Math.random() — all combat is deterministic.
 */

import { findTarget } from '../../combat/TargetAcquisition.js';
import { calculateDamage, applyDamage } from '../../combat/DamageModel.js';
import { transitionToWreck } from '../../combat/WreckState.js';
import { globalStatsEngine } from '../../rules/StatsEngine.js';

/** Feature metadata */
export const WPN_SHOOT_ID = 'WPN_SHOOT';
export const WPN_SHOOT_LANE = 'WEAPON';

/**
 * WpnShootModule - Per-unit ranged combat feature
 *
 * Each unit that has the WPN_SHOOT feature gets one of these.
 * The module tracks fire cooldown timers per unit and orchestrates
 * the full combat tick: acquire → check cooldown → fire → apply damage → wreck.
 */
export class WpnShootModule {
    /**
     * @param {Object} [options]
     * @param {Object} [options.statsEngine] - StatsEngine instance (defaults to globalStatsEngine)
     * @param {Object} [options.shotAllocation] - Internal 4-axis allocation { power, rate, range, accuracy }
     */
    constructor(options = {}) {
        /** @type {import('../../rules/StatsEngine.js').StatsEngine} */
        this.statsEngine = options.statsEngine ?? globalStatsEngine;

        /** @type {Object} Internal shot allocation (4-axis, each 0-1, sums to 1.0) */
        this.shotAllocation = options.shotAllocation ?? {
            power: 0.25,
            rate: 0.25,
            range: 0.25,
            accuracy: 0.25
        };

        /** @type {Map<string, number>} Per-unit fire cooldown timers (unit ID → remaining seconds) */
        this.fireTimers = new Map();
    }

    /**
     * Get remaining cooldown for a unit
     * @param {string} unitId
     * @returns {number} Remaining cooldown in seconds (0 = ready to fire)
     */
    getCooldown(unitId) {
        return this.fireTimers.get(unitId) ?? 0;
    }

    /**
     * Advance the unit's combat for one simulation tick.
     *
     * Steps:
     * 1. Check if unit has WPN_SHOOT allocation (effectiveStats.WPN_SHOOT > 0)
     * 2. Compute shot sub-stats (power, interval, range, accuracy)
     * 3. Decrement fire cooldown timer
     * 4. Use TargetAcquisition.findTarget() to find closest hostile
     * 5. If timer ready and target found: apply damage via DamageModel
     * 6. If target killed: transition to wreck via WreckState
     *
     * @param {import('../../domain/UnitModel.js').UnitModel} unit - The attacking unit
     * @param {Object[]} allUnits - All units in the simulation
     * @param {Object} [terrainQuery] - Terrain query (reserved for LOS checks)
     * @param {number} dt - Time delta in seconds (fixed timestep, e.g. 0.05)
     * @returns {{ fired: boolean, hit: boolean, killed: boolean, targetId: string|null, damage: number }}
     */
    tick(unit, allUnits, terrainQuery, dt) {
        const noAction = { fired: false, hit: false, killed: false, targetId: null, damage: 0 };

        // Step 1: Check if unit has WPN_SHOOT capability
        const shotRating = unit.effectiveStats?.WPN_SHOOT ?? 0;
        if (shotRating <= 0) return noAction;

        // Step 2: Compute shot sub-stats from internal allocation
        const subStats = this.statsEngine.computeShotSubStats(shotRating, this.shotAllocation);

        // Step 3: Decrement fire cooldown timer
        const unitId = unit.id;
        let cooldown = this.fireTimers.get(unitId) ?? 0;
        cooldown -= dt;
        if (cooldown < 0) cooldown = 0;

        // Step 4: Find target using sub-stat range
        const acquisition = findTarget(unit, allUnits, terrainQuery, {
            rangeOverride: subStats.range
        });

        if (!acquisition) {
            // No target — just update timer
            this.fireTimers.set(unitId, cooldown);
            return noAction;
        }

        // Step 5: Check if ready to fire
        if (cooldown > 0) {
            this.fireTimers.set(unitId, cooldown);
            return { fired: false, hit: false, killed: false, targetId: acquisition.target.id, damage: 0 };
        }

        // Fire! Reset cooldown to interval
        this.fireTimers.set(unitId, subStats.interval);

        // Calculate and apply damage using sub-stat power
        const rawDamage = calculateDamage({ shot: subStats.power });
        const result = applyDamage(acquisition.target, rawDamage);

        // Step 6: If killed, transition to wreck
        if (result.killed) {
            transitionToWreck(acquisition.target);
        }

        return {
            fired: true,
            hit: result.damage > 0,
            killed: result.killed,
            targetId: acquisition.target.id,
            damage: result.damage
        };
    }

    /**
     * Reset the module state (clear all fire timers)
     */
    reset() {
        this.fireTimers.clear();
    }

    /**
     * Remove a specific unit's fire timer (e.g. when unit is destroyed)
     * @param {string} unitId
     */
    removeUnit(unitId) {
        this.fireTimers.delete(unitId);
    }
}
