/**
 * DamageModel - Deterministic damage calculation and application
 *
 * Uses WPN_SHOOT power stat for damage calculation.
 * Delegates actual HP/shield changes to UnitModel.takeDamage().
 *
 * NO Three.js or rendering dependencies.
 * NO Math.random() — all damage is deterministic.
 */

/**
 * Calculate raw damage from attacker stats
 *
 * @param {Object} attackerStats - Attacker's effective stats
 * @param {number} attackerStats.shot - Effective shot rating (used as base damage)
 * @param {Object} [defenderModel] - Defender unit model (reserved for future armor/resist)
 * @returns {number} Raw damage amount
 */
export function calculateDamage(attackerStats, defenderModel = null) {
    const baseDamage = attackerStats?.shot ?? 0;
    if (baseDamage <= 0) return 0;

    // Future: apply defender armor, damage type multipliers, distance falloff
    return baseDamage;
}

/**
 * Apply damage to a unit model
 *
 * Delegates to unitModel.takeDamage() which handles shield absorption.
 *
 * @param {import('../domain/UnitModel.js').UnitModel} unitModel - Target unit
 * @param {number} amount - Damage to apply
 * @returns {{ damage: number, killed: boolean }}
 */
export function applyDamage(unitModel, amount) {
    if (amount <= 0) return { damage: 0, killed: false };

    const healthBefore = unitModel.health;
    const shieldBefore = unitModel.shieldLevel;
    const killed = unitModel.takeDamage(amount);

    // Actual damage dealt is the change in health + shield
    const actualDamage = (shieldBefore - unitModel.shieldLevel) + (healthBefore - unitModel.health);

    return {
        damage: actualDamage,
        killed
    };
}
