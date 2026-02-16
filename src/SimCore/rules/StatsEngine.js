/**
 * StatsEngine - Percentage-Based Stat Calculation System
 *
 * Implements the canonical 7-multiplier formula:
 * EffectiveStat = Base x Alloc x Spec x Extend x Train x Tuning x Context
 *
 * Where:
 * - Base = base value for the feature
 * - Alloc = type allocation percentage (0-1)
 * - Spec = specialization bonus (fewer features = higher bonus)
 * - Extend = feature extension level multiplier (from ResearchManager, default 1.0)
 * - Train = combined feature training x unit training (capped)
 * - Tuning = tuning bonus (1.2 if tuned, else 1.0)
 * - Context = contextual modifier (terrain, status effects, default 1.0)
 *
 * NO Three.js or rendering dependencies.
 * All balance values are externalized to a config object editable via Dev Panel.
 */

/**
 * Default configuration for the stats system
 * All values here are dev-panel editable
 */
export const DEFAULT_STATS_CONFIG = {
    // Base values (meaning of 100% for each feature) — canonical IDs
    baseValues: {
        MOVE_ROLL: 10,          // 10 m/s at 100%
        OPTICAL_VISION: 100,    // 100m range at 100%
        WPN_SHOOT: 100,         // 100 shot rating at 100%
        SHIELD_PASSIVE: 100,    // 100 shield capacity at 100%
        RESEARCH: 100,          // 100 research points at 100%
        DESIGN: 100,            // 100 design points at 100%
        PRODUCE_REPAIR: 100,    // 100 production points at 100%
        RADAR: 100,             // 100m radar range at 100%
        SUBSURFACE_SCAN: 50,    // 50m scan depth at 100%
        MATERA_MINING: 100,     // 100 mining rate at 100%
        MATERA_TRANSPORT: 100,  // 100 transport capacity at 100%
        TERRAIN_SHAPING: 100,   // 100 shaping rate at 100%
        UNIT_CARRIER: 100       // 100 carrier capacity at 100%
    },

    // Minimum allocation per included feature (20% = 0.20)
    minAllocation: 0.20,

    // Maximum number of type slots (Design% / 20, capped at this)
    maxTypeSlots: 10,

    // Design% step (20 = steps of 20, 40, 60...)
    designStep: 20,

    // Specialization bonus table (feature count -> multiplier)
    // Fewer features = higher bonus (specialist units)
    specializationTable: {
        1: 1.50,    // 1 feature -> 150%
        2: 1.25,    // 2 features -> 125%
        3: 1.15,    // 3 features -> 115%
        4: 1.10,    // 4 features -> 110%
        5: 1.00     // 5+ features -> 100% (no bonus)
    },

    // Training caps
    trainingCaps: {
        feature: 3.00,  // Max 300% for individual feature training
        unit: 2.00      // Max 200% for whole-unit training
    },

    // Tuning bonus (only one feature per unit can be tuned)
    tuningBonus: 1.20,  // +20%

    // Fire rate curve params (for Shot feature internal allocation)
    fireRateCurve: {
        minInterval: 0.1,   // Fastest: 0.1 seconds between shots
        maxInterval: 30,    // Slowest: 30 seconds between shots
        maxPct: 300,        // 300% = fastest fire rate
        curve: 1.0          // Curve exponent (1.0 = linear)
    },

    // Shot internal allocation base values (4-axis)
    shotBaseValues: {
        power: 10,      // Base 10 damage
        rate: 1.0,      // Base 1 second between shots (interval)
        range: 10,      // Base 10m range
        accuracy: 100   // Base 100% accuracy
    }
};

/**
 * StatsEngine class
 * Computes effective stats for units based on type allocations and modifiers
 */
export class StatsEngine {
    /**
     * @param {Object} config - Configuration object (uses defaults if not provided)
     */
    constructor(config = null) {
        this.config = config || { ...DEFAULT_STATS_CONFIG };
    }

    /**
     * Update configuration (from Dev Panel)
     * @param {Object} newConfig
     */
    setConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
    }

    /**
     * Get current configuration
     * @returns {Object}
     */
    getConfig() {
        return this.config;
    }

    /**
     * Get specialization bonus based on feature count
     * @param {number} featureCount - Number of features in the type
     * @returns {number} Multiplier (e.g., 1.25 for 125%)
     */
    getSpecializationBonus(featureCount) {
        const table = this.config.specializationTable;

        // Find the right entry (5+ uses the 5 entry)
        const key = Math.min(featureCount, 5);
        return table[key] || 1.0;
    }

    /**
     * Compute the effective stat for a single feature on a unit.
     *
     * Canonical 7-multiplier formula:
     * EffectiveStat = Base x Alloc x Spec x Extend x Train x Tuning x Context
     *
     * @param {string} feature - Feature canonical ID (e.g. 'MOVE_ROLL', 'OPTICAL_VISION')
     * @param {Object} unitData - Unit data containing:
     *   - typeAllocation: { [feature]: percentage } - Type designer allocation (sums to 1.0)
     *   - featureCount: number - Total features in the type
     *   - extendLevels: { [feature]: multiplier } - Per-feature extension level (from Research, default 1.0)
     *   - featureTraining: { [feature]: multiplier } - Per-feature training (1.0-3.0)
     *   - unitTraining: number - Whole-unit training multiplier (1.0-2.0)
     *   - tunedFeature: string|null - Which feature is tuned (only one)
     *   - context: { [feature]: multiplier } - Contextual modifiers (terrain, status, default 1.0)
     * @returns {number} Effective stat value
     */
    computeEffectiveStat(feature, unitData) {
        const config = this.config;

        // Base value for this feature
        const base = config.baseValues[feature] || 100;

        // Type allocation (0.0 - 1.0, default 0 if not allocated)
        const alloc = unitData.typeAllocation?.[feature] || 0;

        // If not allocated, stat is 0
        if (alloc <= 0) {
            return 0;
        }

        // Specialization bonus based on feature count
        const spec = this.getSpecializationBonus(unitData.featureCount || 1);

        // Feature extension level (from ResearchManager, default 1.0)
        const extend = unitData.extendLevels?.[feature] || 1.0;

        // Combined training: feature training x unit training (both capped individually)
        let featureTraining = unitData.featureTraining?.[feature] || 1.0;
        featureTraining = Math.min(featureTraining, config.trainingCaps.feature);

        let unitTraining = unitData.unitTraining || 1.0;
        unitTraining = Math.min(unitTraining, config.trainingCaps.unit);

        const train = featureTraining * unitTraining;

        // Tuning bonus (only if this feature is the tuned one)
        const tuning = (unitData.tunedFeature === feature) ? config.tuningBonus : 1.0;

        // Contextual modifier (terrain, status effects, default 1.0)
        const context = unitData.context?.[feature] ?? 1.0;

        // Compute effective stat: Base x Alloc x Spec x Extend x Train x Tuning x Context
        const effective = base * alloc * spec * extend * train * tuning * context;

        return effective;
    }

    /**
     * Compute all effective stats for a unit (canonical feature IDs)
     * @param {Object} unitData - Unit data (see computeEffectiveStat)
     * @returns {Object} Effective stats keyed by canonical feature ID
     */
    computeAllStats(unitData) {
        const result = {};
        const allocations = unitData.typeAllocation || {};
        for (const feature of Object.keys(allocations)) {
            if (allocations[feature] > 0) {
                result[feature] = this.computeEffectiveStat(feature, unitData);
            }
        }
        return result;
    }

    /**
     * Map fire rate percentage to interval in seconds
     *
     * Formula from master plan:
     *   t = clamp(ratePct / maxPct, 0, 1)
     *   interval = maxInterval * (1 - t)^curve + minInterval * t^curve
     *   interval = interval / shotFactor
     *   interval = clamp(interval, minInterval, maxInterval)
     *
     * @param {number} ratePct - Fire rate allocation percentage (0-300)
     * @param {number} shotFactor - Overall shot rating factor (ShotRating / 100)
     * @returns {number} Interval between shots in seconds
     */
    mapFireRate(ratePct, shotFactor = 1.0) {
        const params = this.config.fireRateCurve;

        // Normalize to 0-1 range
        const t = Math.max(0, Math.min(1, ratePct / params.maxPct));

        // Apply curve
        const tCurved = Math.pow(t, params.curve);
        const oneMinusTCurved = Math.pow(1 - t, params.curve);

        // Interpolate between max and min interval
        let interval = params.maxInterval * oneMinusTCurved + params.minInterval * tCurved;

        // Apply shot factor (better rating = faster)
        if (shotFactor > 0) {
            interval = interval / shotFactor;
        }

        // Clamp to valid range
        interval = Math.max(params.minInterval, Math.min(params.maxInterval, interval));

        return interval;
    }

    /**
     * Compute shot sub-stats from internal 4-axis allocation.
     * Shot has internal allocation: power%, rate%, range%, accuracy% (sums to 100%)
     *
     * @param {number} shotRating - Effective shot rating from main formula
     * @param {Object} internalAlloc - { power: 0-1, rate: 0-1, range: 0-1, accuracy: 0-1 }
     * @returns {Object} { power, interval, range, accuracy }
     */
    computeShotSubStats(shotRating, internalAlloc) {
        const base = this.config.shotBaseValues;
        const shotFactor = shotRating / 100;

        const powerPct = internalAlloc.power || 0.25;
        const ratePct = internalAlloc.rate || 0.25;
        const rangePct = internalAlloc.range || 0.25;
        const accuracyPct = internalAlloc.accuracy || 0.25;

        return {
            power: base.power * powerPct * shotFactor,
            interval: this.mapFireRate(ratePct * 300, shotFactor), // Convert 0-1 to 0-300%
            range: base.range * rangePct * shotFactor,
            accuracy: base.accuracy * accuracyPct * shotFactor
        };
    }

    /**
     * Calculate type slots available based on Design%
     * slots = Design% / 20, capped at maxTypeSlots
     *
     * @param {number} designPct - Design percentage (20, 40, 60... 200)
     * @returns {number} Number of available type slots
     */
    getTypeSlots(designPct) {
        const slots = Math.floor(designPct / this.config.designStep);
        return Math.min(slots, this.config.maxTypeSlots);
    }

    /**
     * Calculate development speed multiplier based on Design%
     * devSpeed = Design% / 100
     *
     * @param {number} designPct - Design percentage
     * @returns {number} Development speed multiplier
     */
    getDevSpeed(designPct) {
        return designPct / 100;
    }

    /**
     * Validate type allocation (must sum to ~100%, each feature >= minAllocation)
     * @param {Object} allocation - { [feature]: percentage }
     * @returns {{ valid: boolean, errors: string[] }}
     */
    validateTypeAllocation(allocation) {
        const errors = [];
        let total = 0;

        for (const [feature, pct] of Object.entries(allocation)) {
            if (pct > 0 && pct < this.config.minAllocation) {
                errors.push(`${feature}: ${(pct * 100).toFixed(0)}% < minimum ${(this.config.minAllocation * 100).toFixed(0)}%`);
            }
            total += pct;
        }

        // Allow small floating point error
        if (Math.abs(total - 1.0) > 0.01) {
            errors.push(`Total allocation ${(total * 100).toFixed(0)}% != 100%`);
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

// Singleton instance for global use
export const globalStatsEngine = new StatsEngine();
