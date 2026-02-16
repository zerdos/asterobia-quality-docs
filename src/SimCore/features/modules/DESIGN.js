/**
 * DESIGN Feature Module - Blueprint Engineering
 *
 * Computes design throughput multiplier from allocation percentage.
 * DesignManager reads this to scale design operations.
 *
 * Lane: TOOL (mutually exclusive with RESEARCH, PRODUCE_REPAIR per tick)
 *
 * NO Three.js or rendering dependencies.
 */

export const DESIGN_ID = 'DESIGN';
export const DESIGN_LANE = 'TOOL';

export class DesignModule {
    /**
     * Compute throughput multiplier from effective stat.
     * At stat=100, throughput=1.0 (baseline speed).
     * Scales linearly: stat=50 → 0.5x, stat=150 → 1.5x.
     *
     * @param {number} effectiveStat - Effective DESIGN stat (0+)
     * @returns {number} Throughput multiplier (0.0+)
     */
    computeThroughput(effectiveStat) {
        if (effectiveStat <= 0) return 0;
        return effectiveStat / 100;
    }

    /**
     * Get throughput multiplier for a unit model.
     * @param {import('../../domain/UnitModel.js').UnitModel} unit
     * @returns {number} Throughput multiplier
     */
    getUnitThroughput(unit) {
        const stat = unit.effectiveStats?.DESIGN ?? 0;
        return this.computeThroughput(stat);
    }
}
