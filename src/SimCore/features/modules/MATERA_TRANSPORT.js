/**
 * MATERA_TRANSPORT Feature Module - Resource Collection & Delivery
 *
 * Collects resources from nearby piles and delivers them to a base position.
 * Applies a 50% speed penalty when carrying cargo.
 *
 * Lane: TOOL (mutually exclusive with other TOOL features)
 *
 * NO Three.js or rendering dependencies.
 */

/** Feature metadata */
export const MATERA_TRANSPORT_ID = 'MATERA_TRANSPORT';
export const MATERA_TRANSPORT_LANE = 'TOOL';

/** Transport states */
export const TransportState = Object.freeze({
    IDLE: 'IDLE',
    COLLECTING: 'COLLECTING',
    DELIVERING: 'DELIVERING'
});

/** Speed multiplier when carrying cargo */
const CARGO_SPEED_PENALTY = 0.5;

/** Default collection range */
const DEFAULT_COLLECT_RANGE = 5;

/** Default delivery range */
const DEFAULT_DELIVER_RANGE = 5;

/**
 * Compute distance between two 3D points
 * @param {{x:number,y:number,z:number}} a
 * @param {{x:number,y:number,z:number}} b
 * @returns {number}
 */
function distance3D(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export class MateraTransportModule {
    /**
     * @param {Object} [options]
     * @param {number} [options.cargoCapacity=50] - Max cargo the unit can carry
     */
    constructor(options = {}) {
        /** @type {string} */
        this.state = TransportState.IDLE;

        /** @type {number} Current cargo amount */
        this.cargo = 0;

        /** @type {number} Maximum cargo capacity */
        this.cargoCapacity = options.cargoCapacity ?? 50;

        /** @type {string} Resource type being carried */
        this.resourceType = 'MATERA';

        /** @type {number} Total resources delivered */
        this.totalDelivered = 0;
    }

    /**
     * Get current transport state
     * @returns {string}
     */
    getState() {
        return this.state;
    }

    /**
     * Perform one transport tick.
     *
     * When COLLECTING: picks up resources from nearby pile.
     * When DELIVERING: drops off cargo at base position.
     * Applies speed penalty when carrying cargo.
     *
     * @param {Object} unit - Unit model (needs: position, speed)
     * @param {import('../../../SimCore/economy/PileManager.js').PileManager} pileManager
     * @param {{x:number,y:number,z:number}} basePosition - Delivery target position
     * @param {Object} [options]
     * @param {number} [options.collectRange=5] - Range to collect from piles
     * @param {number} [options.deliverRange=5] - Range to deliver at base
     * @returns {{ state: string, collected: number, delivered: number }}
     */
    tick(unit, pileManager, basePosition, options = {}) {
        const collectRange = options.collectRange ?? DEFAULT_COLLECT_RANGE;
        const deliverRange = options.deliverRange ?? DEFAULT_DELIVER_RANGE;

        let collected = 0;
        let delivered = 0;

        switch (this.state) {
            case TransportState.IDLE:
                // No action when idle
                this._updateSpeedPenalty(unit);
                break;

            case TransportState.COLLECTING:
                collected = this._tryCollect(unit, pileManager, collectRange);
                // If full, switch to delivering
                if (this.cargo >= this.cargoCapacity) {
                    this.state = TransportState.DELIVERING;
                }
                this._updateSpeedPenalty(unit);
                break;

            case TransportState.DELIVERING: {
                const distToBase = distance3D(unit.position, basePosition);
                if (distToBase <= deliverRange) {
                    delivered = this.cargo;
                    this.totalDelivered += delivered;
                    this.cargo = 0;
                    this.state = TransportState.COLLECTING;
                }
                this._updateSpeedPenalty(unit);
                break;
            }
        }

        return { state: this.state, collected, delivered };
    }

    /**
     * Start collecting resources
     */
    startCollecting() {
        this.state = TransportState.COLLECTING;
    }

    /**
     * Start delivering resources (if carrying cargo)
     */
    startDelivering() {
        if (this.cargo > 0) {
            this.state = TransportState.DELIVERING;
        }
    }

    /**
     * Try to collect from nearby piles
     * @private
     */
    _tryCollect(unit, pileManager, range) {
        const space = this.cargoCapacity - this.cargo;
        if (space <= 0) return 0;

        const nearby = pileManager.getPilesNear(unit.position, range);
        if (nearby.length === 0) return 0;

        // Pick closest pile with resources (deterministic: lowest ID tiebreaker)
        let bestPile = null;
        let bestDist = Infinity;
        for (const p of nearby) {
            if (p.amount <= 0) continue;
            const dist = distance3D(unit.position, p.position);
            if (dist < bestDist || (dist === bestDist && p.id < bestPile.id)) {
                bestPile = p;
                bestDist = dist;
            }
        }

        if (!bestPile) return 0;

        const toCollect = Math.min(space, bestPile.amount);
        const removed = pileManager.removeFromPile(bestPile.id, toCollect);
        this.cargo += removed;
        this.resourceType = bestPile.resourceType;
        return removed;
    }

    /**
     * Apply or remove cargo speed penalty
     * @private
     */
    _updateSpeedPenalty(unit) {
        if (this.cargo > 0) {
            unit.waterSlowdownFactor = CARGO_SPEED_PENALTY;
        } else {
            unit.waterSlowdownFactor = 1.0;
        }
    }

    /**
     * Reset module state
     */
    reset() {
        this.state = TransportState.IDLE;
        this.cargo = 0;
        this.totalDelivered = 0;
    }
}
