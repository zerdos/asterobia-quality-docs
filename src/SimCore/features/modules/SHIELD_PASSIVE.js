/**
 * SHIELD_PASSIVE Feature Module - Passive Defense
 *
 * Computes shield capacity from allocation and manages shield regeneration.
 * Shield absorbs damage before HP (already handled by UnitModel.takeDamage).
 *
 * Lane: WEAPON (mutually exclusive with WPN_SHOOT per tick)
 *
 * NO Three.js or rendering dependencies.
 */

/** Feature metadata */
export const SHIELD_PASSIVE_ID = 'SHIELD_PASSIVE';
export const SHIELD_PASSIVE_LANE = 'WEAPON';

/**
 * ShieldPassiveModule - Per-unit passive defense feature
 *
 * Each unit that has the SHIELD_PASSIVE feature gets one of these.
 * The module computes maximum shield capacity from the unit's effective
 * SHIELD_PASSIVE stat and regenerates shield each tick.
 */
export class ShieldPassiveModule {
    /**
     * @param {Object} [options]
     * @param {number} [options.capacityFactor=0.5] - Shield capacity as fraction of maxHealth (at 100% stat)
     * @param {number} [options.regenRate=0.01] - Regen rate: fraction of max shield per tick
     */
    constructor(options = {}) {
        /** Shield capacity as fraction of maxHealth (at 100% stat) */
        this.capacityFactor = options.capacityFactor ?? 0.5;
        /** Regen rate: fraction of max shield per tick */
        this.regenRate = options.regenRate ?? 0.01;
    }

    /**
     * Compute maximum shield capacity from effective stat.
     * Formula: shieldMax = maxHealth * (stat / 100) * capacityFactor
     *
     * @param {number} effectiveStat - Effective SHIELD_PASSIVE stat (0-150+)
     * @param {number} maxHealth - Unit's maxHealth
     * @returns {number} Maximum shield capacity
     */
    computeMaxShield(effectiveStat, maxHealth) {
        if (effectiveStat <= 0 || maxHealth <= 0) return 0;
        return maxHealth * (effectiveStat / 100) * this.capacityFactor;
    }

    /**
     * Compute shield regeneration amount per tick.
     * Regen = maxShield * regenRate
     *
     * @param {number} maxShield - Maximum shield capacity
     * @returns {number} Shield points regenerated per tick
     */
    computeRegen(maxShield) {
        if (maxShield <= 0) return 0;
        return maxShield * this.regenRate;
    }

    /**
     * Tick: regenerate shield for a unit.
     * Does NOT handle damage (UnitModel.takeDamage does that).
     *
     * @param {import('../../domain/UnitModel.js').UnitModel} unit
     * @returns {{ maxShield: number, regen: number, shieldBefore: number, shieldAfter: number }}
     */
    tick(unit) {
        const stat = unit.effectiveStats?.SHIELD_PASSIVE ?? 0;
        const maxShield = this.computeMaxShield(stat, unit.maxHealth);
        const shieldBefore = unit.shieldLevel;

        if (maxShield <= 0) {
            unit.shieldLevel = 0;
            return { maxShield: 0, regen: 0, shieldBefore, shieldAfter: 0 };
        }

        // Clamp current shield to max (in case stat decreased)
        if (unit.shieldLevel > maxShield) {
            unit.shieldLevel = maxShield;
        }

        // Regenerate
        const regen = this.computeRegen(maxShield);
        unit.shieldLevel = Math.min(unit.shieldLevel + regen, maxShield);

        return {
            maxShield,
            regen,
            shieldBefore,
            shieldAfter: unit.shieldLevel
        };
    }
}
