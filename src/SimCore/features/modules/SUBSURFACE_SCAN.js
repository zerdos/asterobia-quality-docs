/**
 * SUBSURFACE_SCAN Feature Module - Deposit Discovery
 *
 * Toggleable active perception feature. When active, discovers
 * nearby resource deposits for the unit's owning player.
 *
 * Lane: PERCEPTION (mutually exclusive with other PERCEPTION features)
 *
 * NO Three.js or rendering dependencies.
 */

/** Feature metadata */
export const SUBSURFACE_SCAN_ID = 'SUBSURFACE_SCAN';
export const SUBSURFACE_SCAN_LANE = 'PERCEPTION';

/**
 * Compute squared distance between two 3D points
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

export class SubsurfaceScanModule {
    constructor() {
        /** @type {boolean} Whether scanning is active */
        this.active = false;

        /** @type {number} Count of deposits discovered this session */
        this.totalDiscovered = 0;
    }

    /**
     * Enable or disable scanning
     * @param {boolean} enabled
     */
    setActive(enabled) {
        this.active = enabled;
    }

    /**
     * Perform one scan tick. Discovers deposits within range for the unit's player.
     *
     * @param {Object} unit - Unit model (needs: position, playerId)
     * @param {import('../../../SimCore/economy/DepositRegistry.js').DepositRegistry} depositRegistry
     * @param {number} scanRange - Detection radius
     * @returns {{ discovered: string[] }} IDs of newly discovered deposits this tick
     */
    tick(unit, depositRegistry, scanRange) {
        if (!this.active) {
            return { discovered: [] };
        }

        const playerId = unit.playerId;
        if (!playerId) {
            return { discovered: [] };
        }

        const nearby = depositRegistry.getDepositsNear(unit.position, scanRange);
        const discovered = [];

        for (const deposit of nearby) {
            const wasNew = depositRegistry.discoverDeposit(deposit.id, playerId);
            if (wasNew) {
                discovered.push(deposit.id);
                this.totalDiscovered++;
            }
        }

        return { discovered };
    }

    /**
     * Reset module state
     */
    reset() {
        this.active = false;
        this.totalDiscovered = 0;
    }
}
