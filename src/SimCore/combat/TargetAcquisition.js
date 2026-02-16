/**
 * TargetAcquisition - Deterministic hostile target selection
 *
 * Finds the closest hostile unit within weapon range.
 * Deterministic: when distances are equal, lower unit ID wins.
 *
 * NO Three.js or rendering dependencies.
 * NO Math.random() — pure deterministic logic.
 */

/**
 * Compute squared distance between two positions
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

/**
 * Find the best target for an attacker from a list of units.
 *
 * Selection criteria (in order):
 * 1. Must be a different player (hostile)
 * 2. Must be operational (alive and not disabled)
 * 3. Must be within weapon range
 * 4. Closest distance wins
 * 5. Tiebreaker: lower unit ID wins (deterministic)
 *
 * @param {Object} attacker - Attacking unit (needs: position, playerId, effectiveStats.shot)
 * @param {Object[]} allUnits - All units to consider
 * @param {Object} [terrainQuery] - Reserved for future line-of-sight checks
 * @param {Object} [options]
 * @param {number} [options.rangeOverride] - Override weapon range (for testing)
 * @returns {{ target: Object, distance: number } | null}
 */
export function findTarget(attacker, allUnits, terrainQuery = null, options = {}) {
    const range = options.rangeOverride ?? attacker.effectiveStats?.shot ?? 0;
    if (range <= 0) return null;

    const rangeSq = range * range;
    const attackerPos = attacker.position;
    const attackerPlayer = attacker.playerId;

    let bestTarget = null;
    let bestDistSq = Infinity;
    let bestId = null;

    for (const unit of allUnits) {
        // Skip self
        if (unit.id === attacker.id) continue;

        // Skip friendly units
        if (unit.playerId === attackerPlayer) continue;

        // Skip dead/disabled units
        if (unit.disabled || unit.health <= 0) continue;

        const dSq = distSq(attackerPos, unit.position);

        // Skip out-of-range
        if (dSq > rangeSq) continue;

        // Closer wins; on tie, lower ID wins
        if (dSq < bestDistSq || (dSq === bestDistSq && unit.id < bestId)) {
            bestTarget = unit;
            bestDistSq = dSq;
            bestId = unit.id;
        }
    }

    if (!bestTarget) return null;

    return {
        target: bestTarget,
        distance: Math.sqrt(bestDistSq)
    };
}
