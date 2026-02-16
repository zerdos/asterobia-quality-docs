/**
 * PRODUCE_REPAIR Feature Module - Manufacturing & Repair
 *
 * Computes production/repair throughput multiplier from allocation percentage.
 * ProductionManager reads this to scale build queue progress per tick.
 *
 * Lane: TOOL (mutually exclusive with RESEARCH, DESIGN per tick)
 *
 * NO Three.js or rendering dependencies.
 */

export const PRODUCE_REPAIR_ID = 'PRODUCE_REPAIR';
export const PRODUCE_REPAIR_LANE = 'TOOL';

export class ProduceRepairModule {
    /**
     * Compute throughput multiplier from effective stat.
     * At stat=100, throughput=1.0 (baseline speed).
     * Scales linearly: stat=50 → 0.5x, stat=150 → 1.5x.
     *
     * @param {number} effectiveStat - Effective PRODUCE_REPAIR stat (0+)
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
        const stat = unit.effectiveStats?.PRODUCE_REPAIR ?? 0;
        return this.computeThroughput(stat);
    }
}
