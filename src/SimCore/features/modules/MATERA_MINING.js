/**
 * MATERA_MINING Feature Module - Stationary Resource Extraction
 *
 * Extracts resources from a deposit when the unit is stationary and
 * near a deposit. Creates or adds to a resource pile at the unit's position.
 *
 * Lane: TOOL (mutually exclusive with other TOOL features)
 *
 * NO Three.js or rendering dependencies.
 */

/** Feature metadata */
export const MATERA_MINING_ID = 'MATERA_MINING';
export const MATERA_MINING_LANE = 'TOOL';

/** Default mining proximity radius */
const DEFAULT_MINING_RANGE = 5;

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

export class MateraMiningModule {
    constructor() {
        /** @type {string|null} ID of the deposit currently being mined */
        this.targetDepositId = null;

        /** @type {string|null} ID of the output pile */
        this.outputPileId = null;

        /** @type {number} Total resources extracted this session */
        this.totalExtracted = 0;
    }

    /**
     * Perform one mining tick.
     *
     * Unit must be stationary (currentSpeed === 0) and near a deposit.
     * Extracts miningRate resources from deposit and adds to a pile
     * at the unit's position.
     *
     * @param {Object} unit - Unit model (needs: position, currentSpeed)
     * @param {import('../../../SimCore/economy/DepositRegistry.js').DepositRegistry} depositRegistry
     * @param {import('../../../SimCore/economy/PileManager.js').PileManager} pileManager
     * @param {number} miningRate - Resources extracted per tick
     * @param {Object} [options]
     * @param {number} [options.miningRange=5] - Max distance to deposit
     * @param {number} [options.currentTick=0] - Current sim tick for pile creation
     * @returns {{ extracted: number, depositId: string|null, pileId: string|null }}
     */
    tick(unit, depositRegistry, pileManager, miningRate, options = {}) {
        const miningRange = options.miningRange ?? DEFAULT_MINING_RANGE;
        const currentTick = options.currentTick ?? 0;

        // Must be stationary to mine
        if (unit.currentSpeed > 0) {
            return { extracted: 0, depositId: null, pileId: null };
        }

        // Find nearest deposit in range
        const nearby = depositRegistry.getDepositsNear(unit.position, miningRange);
        if (nearby.length === 0) {
            this.targetDepositId = null;
            return { extracted: 0, depositId: null, pileId: null };
        }

        // Pick closest deposit (deterministic: lowest ID tiebreaker)
        let bestDeposit = null;
        let bestDist = Infinity;
        for (const d of nearby) {
            if (d.amount <= 0) continue;
            const dist = distance3D(unit.position, d.position);
            if (dist < bestDist || (dist === bestDist && d.id < bestDeposit.id)) {
                bestDeposit = d;
                bestDist = dist;
            }
        }

        if (!bestDeposit) {
            this.targetDepositId = null;
            return { extracted: 0, depositId: null, pileId: null };
        }

        this.targetDepositId = bestDeposit.id;

        // Extract from deposit
        const extracted = depositRegistry.depleteDeposit(bestDeposit.id, miningRate);
        if (extracted <= 0) {
            return { extracted: 0, depositId: bestDeposit.id, pileId: null };
        }

        // Add to existing output pile or create new one
        let pileId = this.outputPileId;
        if (pileId) {
            const pile = pileManager.getPile(pileId);
            if (!pile) {
                // Pile was removed, create new
                pileId = null;
                this.outputPileId = null;
            }
        }

        if (!pileId) {
            const pile = pileManager.createPile({
                position: { ...unit.position },
                resourceType: bestDeposit.resourceType,
                amount: 0,
                maxAmount: 1000,
                createdAtTick: currentTick
            });
            pileId = pile.id;
            this.outputPileId = pileId;
        }

        pileManager.addToPile(pileId, extracted);
        this.totalExtracted += extracted;

        return { extracted, depositId: bestDeposit.id, pileId };
    }

    /**
     * Reset module state
     */
    reset() {
        this.targetDepositId = null;
        this.outputPileId = null;
        this.totalExtracted = 0;
    }
}
