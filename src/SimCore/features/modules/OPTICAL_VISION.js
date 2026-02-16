/**
 * OPTICAL_VISION Feature Module - Passive Perception
 *
 * Computes vision radius from allocation percentage.
 * VisionSystem reads effectiveStats.OPTICAL_VISION to determine reveal radius.
 *
 * Lane: PERCEPTION (mutually exclusive with other PERCEPTION features)
 *
 * NO Three.js or rendering dependencies.
 */

export const OPTICAL_VISION_ID = 'OPTICAL_VISION';
export const OPTICAL_VISION_LANE = 'PERCEPTION';

export class OpticalVisionModule {
    constructor(options = {}) {
        this.minRadius = options.minRadius ?? 5;
        this.maxRadius = options.maxRadius ?? 40;  // matches VisionSystem maxVisionRadius
    }

    /**
     * Compute vision radius from effective stat value.
     * The effectiveStat comes from StatsEngine: Base(100) x Alloc x Spec x ...
     * We normalize to a 0-100 range and interpolate between min/max radius.
     *
     * @param {number} effectiveStat - Effective OPTICAL_VISION stat (0-150+)
     * @returns {number} Vision radius in world units
     */
    computeRadius(effectiveStat) {
        if (effectiveStat <= 0) return 0;
        const normalized = Math.min(effectiveStat / 100, 1.5); // cap at 150%
        return this.minRadius + (this.maxRadius - this.minRadius) * Math.min(normalized, 1.0)
            + (this.maxRadius * 0.2) * Math.max(normalized - 1.0, 0); // bonus beyond 100%
    }

    /**
     * Get vision radius for a unit model.
     * Reads effectiveStats.OPTICAL_VISION directly.
     *
     * @param {import('../../domain/UnitModel.js').UnitModel} unit
     * @returns {number} Vision radius
     */
    getVisionRadius(unit) {
        const stat = unit.effectiveStats?.OPTICAL_VISION ?? 0;
        return this.computeRadius(stat);
    }
}
