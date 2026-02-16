/**
 * TerrainQuery - Abstract interface for terrain queries
 *
 * SimCore modules use this to get terrain info without Three.js dependency.
 * The render layer provides a concrete implementation that wraps the actual
 * planet mesh raycasting. SimCore only depends on this interface.
 *
 * NO Three.js or rendering dependencies allowed here.
 */

export class TerrainQuery {
    /**
     * Get terrain height at a position
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number} height above planet center
     */
    getHeight(x, y, z) {
        throw new Error('TerrainQuery.getHeight() not implemented');
    }

    /**
     * Get terrain surface normal at a position
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {{x: number, y: number, z: number}} unit normal vector
     */
    getNormal(x, y, z) {
        throw new Error('TerrainQuery.getNormal() not implemented');
    }

    /**
     * Get slope angle in degrees at a position
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number} angle in degrees (0 = flat, 90 = vertical)
     */
    getSlopeAngle(x, y, z) {
        throw new Error('TerrainQuery.getSlopeAngle() not implemented');
    }

    /**
     * Get slope angle between two positions (for movement direction)
     * @param {number} fromX
     * @param {number} fromY
     * @param {number} fromZ
     * @param {number} toX
     * @param {number} toY
     * @param {number} toZ
     * @returns {number} signed angle in degrees (positive = uphill)
     */
    getSlopeBetween(fromX, fromY, fromZ, toX, toY, toZ) {
        throw new Error('TerrainQuery.getSlopeBetween() not implemented');
    }

    /**
     * Check if a position is underwater
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {boolean}
     */
    isUnderwater(x, y, z) {
        throw new Error('TerrainQuery.isUnderwater() not implemented');
    }

    /**
     * Get water depth at position (0 if above water)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    getWaterDepth(x, y, z) {
        throw new Error('TerrainQuery.getWaterDepth() not implemented');
    }
}

/**
 * MockTerrainQuery - Configurable mock for testing
 *
 * Returns preset values or uses callback functions.
 * Useful for unit tests that need deterministic terrain responses.
 */
export class MockTerrainQuery extends TerrainQuery {
    /**
     * @param {Object} [options]
     * @param {number} [options.height=100] - Default height to return
     * @param {{x: number, y: number, z: number}} [options.normal] - Default normal (radial)
     * @param {number} [options.slopeAngle=0] - Default slope angle in degrees
     * @param {number} [options.slopeBetween=0] - Default slope between positions
     * @param {boolean} [options.underwater=false] - Default underwater state
     * @param {number} [options.waterDepth=0] - Default water depth
     * @param {Function} [options.heightFn] - Custom height function(x, y, z)
     * @param {Function} [options.normalFn] - Custom normal function(x, y, z)
     * @param {Function} [options.slopeAngleFn] - Custom slope angle function(x, y, z)
     * @param {Function} [options.slopeBetweenFn] - Custom slope-between function
     */
    constructor(options = {}) {
        super();
        this._height = options.height ?? 100;
        this._normal = options.normal ?? { x: 0, y: 1, z: 0 };
        this._slopeAngle = options.slopeAngle ?? 0;
        this._slopeBetween = options.slopeBetween ?? 0;
        this._underwater = options.underwater ?? false;
        this._waterDepth = options.waterDepth ?? 0;
        this._heightFn = options.heightFn ?? null;
        this._normalFn = options.normalFn ?? null;
        this._slopeAngleFn = options.slopeAngleFn ?? null;
        this._slopeBetweenFn = options.slopeBetweenFn ?? null;
    }

    getHeight(x, y, z) {
        if (this._heightFn) return this._heightFn(x, y, z);
        return this._height;
    }

    getNormal(x, y, z) {
        if (this._normalFn) return this._normalFn(x, y, z);
        return { ...this._normal };
    }

    getSlopeAngle(x, y, z) {
        if (this._slopeAngleFn) return this._slopeAngleFn(x, y, z);
        return this._slopeAngle;
    }

    getSlopeBetween(fromX, fromY, fromZ, toX, toY, toZ) {
        if (this._slopeBetweenFn) return this._slopeBetweenFn(fromX, fromY, fromZ, toX, toY, toZ);
        return this._slopeBetween;
    }

    isUnderwater(x, y, z) {
        return this._underwater;
    }

    getWaterDepth(x, y, z) {
        return this._waterDepth;
    }
}
