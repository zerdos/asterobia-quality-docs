/**
 * RESEARCH Feature Module - Knowledge Acquisition
 *
 * Computes research throughput multiplier from allocation percentage.
 * ResearchManager reads this to scale job progress per tick.
 *
 * Lane: TOOL (mutually exclusive with DESIGN, PRODUCE_REPAIR per tick)
 *
 * NO Three.js or rendering dependencies.
 */

export const RESEARCH_ID = 'RESEARCH';
export const RESEARCH_LANE = 'TOOL';

export class ResearchModule {
    /**
     * Compute throughput multiplier from effective stat.
     * At stat=100, throughput=1.0 (baseline speed).
     * Scales linearly: stat=50 → 0.5x, stat=150 → 1.5x.
     *
     * @param {number} effectiveStat - Effective RESEARCH stat (0+)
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
        const stat = unit.effectiveStats?.RESEARCH ?? 0;
        return this.computeThroughput(stat);
    }
}
