/**
 * SlopePhysics - Slope-based movement speed modifiers
 *
 * Implements the 4 slope bands defined in IMPLEMENTATION_GATES.md:
 *   Band 0: 0-10°   FLAT      → multiplier 1.0
 *   Band 1: 10-40°  PENALTY   → lerp(1.0, 0.3, (angle-10)/30)
 *   Band 2: 40-60°  CRITICAL  → lerp(0.3, 0.05, (angle-40)/20)
 *   Band 3: >60°    BLOCKED   → multiplier 0.0
 *
 * NO Three.js or rendering dependencies.
 */

/**
 * Slope band thresholds and labels
 */
export const SLOPE_BANDS = Object.freeze({
    FLAT_MAX: 10,
    PENALTY_MAX: 40,
    CRITICAL_MAX: 60,
    labels: Object.freeze(['FLAT', 'PENALTY', 'CRITICAL', 'BLOCKED'])
});

/**
 * Linear interpolation
 * @param {number} a - Start value
 * @param {number} b - End value
 * @param {number} t - Parameter 0-1
 * @returns {number}
 */
function lerp(a, b, t) {
    return a + (b - a) * t;
}

/**
 * Get slope band index for an angle
 * @param {number} angleDeg - Slope angle in degrees (absolute value used)
 * @returns {number} Band index 0-3
 */
export function getSlopeBand(angleDeg) {
    const abs = Math.abs(angleDeg);
    if (abs <= SLOPE_BANDS.FLAT_MAX) return 0;
    if (abs <= SLOPE_BANDS.PENALTY_MAX) return 1;
    if (abs <= SLOPE_BANDS.CRITICAL_MAX) return 2;
    return 3;
}

/**
 * Get speed multiplier for a given slope angle
 * @param {number} angleDeg - Slope angle in degrees (absolute value used)
 * @returns {number} Speed multiplier 0.0-1.0
 */
export function getSlopeSpeedMultiplier(angleDeg) {
    const abs = Math.abs(angleDeg);

    if (abs <= SLOPE_BANDS.FLAT_MAX) {
        return 1.0;
    }

    if (abs <= SLOPE_BANDS.PENALTY_MAX) {
        const t = (abs - SLOPE_BANDS.FLAT_MAX) / (SLOPE_BANDS.PENALTY_MAX - SLOPE_BANDS.FLAT_MAX);
        return lerp(1.0, 0.3, t);
    }

    if (abs <= SLOPE_BANDS.CRITICAL_MAX) {
        const t = (abs - SLOPE_BANDS.PENALTY_MAX) / (SLOPE_BANDS.CRITICAL_MAX - SLOPE_BANDS.PENALTY_MAX);
        return lerp(0.3, 0.05, t);
    }

    // Band 3: BLOCKED
    return 0.0;
}

/**
 * Check if a slope angle is traversable
 * @param {number} angleDeg - Slope angle in degrees
 * @returns {boolean} false if band 3 (>60°)
 */
export function canTraverse(angleDeg) {
    return Math.abs(angleDeg) <= SLOPE_BANDS.CRITICAL_MAX;
}

/**
 * Get full slope effect info for a given angle
 * @param {number} angleDeg - Slope angle in degrees
 * @returns {{ band: number, multiplier: number, canTraverse: boolean, label: string }}
 */
export function getSlopeEffect(angleDeg) {
    const band = getSlopeBand(angleDeg);
    const multiplier = getSlopeSpeedMultiplier(angleDeg);
    return {
        band,
        multiplier,
        canTraverse: band < 3,
        label: SLOPE_BANDS.labels[band]
    };
}
