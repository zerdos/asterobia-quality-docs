/**
 * PathFollower - Extracted path-following logic from Unit.js
 *
 * Owns: waypoint arrival, tangent-based speed, path traversal, loop handling.
 * Does NOT own: meshes, visuals, dust particles, terrain projection, rock collision.
 *
 * This is Step 1 of the incremental extraction:
 * Unit.js keeps its original code; PathFollower runs in parallel for verification.
 *
 * Engine-agnostic: uses plain {x,y,z} objects, no Three.js dependency.
 *
 * NO Math.random(), no Date.now().
 */

/**
 * @typedef {Object} Vec3
 * @property {number} x
 * @property {number} y
 * @property {number} z
 */

/**
 * Distance between two 3D points
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {number}
 */
function dist3(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Normalize a vector in place, returns its length
 * @param {Vec3} v - Mutated in place
 * @returns {number} Original length
 */
function normalize3(v) {
    const len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (len > 0) { v.x /= len; v.y /= len; v.z /= len; }
    return len;
}

/**
 * Dot product of two vectors
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {number}
 */
function dot3(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** @enum {string} */
export const FollowState = {
    IDLE: 'IDLE',
    FOLLOWING: 'FOLLOWING',
    ARRIVED: 'ARRIVED'
};

export class PathFollower {
    constructor(options = {}) {
        /** Path points (plain {x,y,z} objects) */
        this.path = [];
        /** Current index into path */
        this.pathIndex = 0;
        /** Is actively following a path */
        this.isFollowing = false;
        /** Looping enabled */
        this.loopingEnabled = false;
        /** Path is a closed loop */
        this.isPathClosed = false;
        /** Previous curve dot for asymmetric easing */
        this._lastCurveDot = 1.0;
        /** Previous path index for crossing detection */
        this._prevPathIndex = 0;

        // Waypoint tracking
        this.waypoints = [];
        this.pathSegmentIndices = [];
        this.targetWaypointId = null;
        this.lastWaypointId = null;

        // Command queue reference
        this.commands = [];
        this.currentCommandIndex = 0;

        /** Events emitted during tick */
        this._events = [];
    }

    /**
     * Set a new path for the follower.
     * @param {Vec3[]} path - Array of path points
     * @param {Object} [options]
     * @param {boolean} [options.loop=false]
     * @param {boolean} [options.closed=false]
     */
    setPath(path, options = {}) {
        this.path = path || [];
        this.pathIndex = 0;
        this.isFollowing = path && path.length > 0;
        this.loopingEnabled = options.loop ?? false;
        this.isPathClosed = options.closed ?? false;
        this._lastCurveDot = 1.0;
        this._prevPathIndex = 0;
    }

    /**
     * Compute tangent-based speed factor for approaching/exiting curves.
     * Uses asymmetric easing: more aggressive slowdown on approach, faster recovery on exit.
     *
     * @param {number} speed - Current base speed (for look-ahead distance)
     * @returns {number} Speed multiplier [0.1, 1.0]
     */
    computeTangentSpeed(speed) {
        if (!this.path || this.path.length < 2) return 1.0;

        const idx = this.pathIndex;
        const nextIdx = Math.min(this.path.length - 1, idx + 1);
        if (nextIdx <= idx) return 1.0;

        // Current tangent
        const currentTangent = {
            x: this.path[nextIdx].x - this.path[idx].x,
            y: this.path[nextIdx].y - this.path[idx].y,
            z: this.path[nextIdx].z - this.path[idx].z
        };
        normalize3(currentTangent);

        // Look ahead ~1.5s
        const lookAhead = Math.max(3.0, speed * 1.5);
        let futureIdx = idx;
        let distAccum = 0;

        for (let i = idx; i < this.path.length - 1; i++) {
            distAccum += dist3(this.path[i], this.path[i + 1]);
            if (distAccum >= lookAhead) { futureIdx = i; break; }
        }

        const futureNextIdx = Math.min(this.path.length - 1, futureIdx + 1);
        if (futureNextIdx <= futureIdx) return 1.0;

        const futureTangent = {
            x: this.path[futureNextIdx].x - this.path[futureIdx].x,
            y: this.path[futureNextIdx].y - this.path[futureIdx].y,
            z: this.path[futureNextIdx].z - this.path[futureIdx].z
        };
        normalize3(futureTangent);

        const rawDot = dot3(currentTangent, futureTangent);
        const mappedDot = (rawDot + 1.0) * 0.5; // -1..1 → 0..1

        const prevDot = this._lastCurveDot;
        this._lastCurveDot = mappedDot;

        const entering = mappedDot < prevDot;
        let factor;
        if (entering) {
            factor = Math.pow(Math.max(0, mappedDot), 1.5); // aggressive slowdown
        } else {
            factor = Math.pow(Math.max(0, mappedDot), 0.5); // fast recovery
        }

        return Math.max(0.1, factor);
    }

    /**
     * Advance position along the path by a given distance.
     * Pure position logic — no terrain projection or collision.
     *
     * @param {Vec3} position - Current position (mutated in place)
     * @param {number} moveDistance - Distance to travel this tick
     * @returns {{ state: string, distanceMoved: number, arrivedWaypoints: string[] }}
     */
    advance(position, moveDistance) {
        this._events = [];
        const arrivedWaypoints = [];

        if (!this.isFollowing || !this.path || this.path.length === 0) {
            return { state: FollowState.IDLE, distanceMoved: 0, arrivedWaypoints };
        }

        let remaining = moveDistance;
        let iterations = 0;
        const maxIterations = 100;

        while (remaining > 0 && iterations < maxIterations) {
            iterations++;

            // Bounds check
            if (this.pathIndex >= this.path.length) {
                if (this.loopingEnabled || this.isPathClosed) {
                    this.pathIndex = 0;
                } else {
                    this.isFollowing = false;
                    return { state: FollowState.ARRIVED, distanceMoved: moveDistance - remaining, arrivedWaypoints };
                }
            }

            const target = this.path[this.pathIndex];
            if (!target) break;

            const d = dist3(position, target);

            if (d <= remaining) {
                // Reached this path point
                position.x = target.x;
                position.y = target.y;
                position.z = target.z;
                remaining -= d;

                const prevIdx = this._prevPathIndex;
                this._prevPathIndex = this.pathIndex;
                this.pathIndex++;

                // Waypoint arrival detection
                this._checkWaypointArrival(prevIdx, this.pathIndex, arrivedWaypoints);
            } else {
                // Move toward target
                const dir = { x: target.x - position.x, y: target.y - position.y, z: target.z - position.z };
                const len = normalize3(dir);
                if (len > 0) {
                    position.x += dir.x * remaining;
                    position.y += dir.y * remaining;
                    position.z += dir.z * remaining;
                }
                remaining = 0;
            }
        }

        // First-time initialization
        if (this.waypoints.length > 1 && !this.targetWaypointId) {
            this._initializeWaypointTracking();
        }

        return {
            state: this.isFollowing ? FollowState.FOLLOWING : FollowState.ARRIVED,
            distanceMoved: moveDistance - remaining,
            arrivedWaypoints
        };
    }

    /**
     * Check if a waypoint was crossed during path traversal.
     * @private
     */
    _checkWaypointArrival(prevPathIdx, currentPathIdx, arrivedWaypoints) {
        if (!this.pathSegmentIndices || !this.waypoints || this.waypoints.length === 0 || !this.targetWaypointId) {
            return;
        }

        const targetWpIdx = this.waypoints.findIndex(wp => wp.id === this.targetWaypointId);
        if (targetWpIdx === -1) return;

        const arrivalPathIdx = this.pathSegmentIndices[targetWpIdx];
        if (arrivalPathIdx === undefined) return;

        let crossed = false;

        if (targetWpIdx === 0 && (this.loopingEnabled || this.isPathClosed)) {
            const didWrap = prevPathIdx > this.path.length * 0.5 && currentPathIdx < this.path.length * 0.2;
            crossed = didWrap && currentPathIdx >= arrivalPathIdx;
        } else {
            crossed = prevPathIdx < arrivalPathIdx && currentPathIdx >= arrivalPathIdx;
        }

        if (crossed) {
            const arrivedWp = this.waypoints[targetWpIdx];
            this.lastWaypointId = arrivedWp.id;
            arrivedWaypoints.push(arrivedWp.id);

            // Advance target
            let nextIdx = targetWpIdx + 1;
            if (nextIdx >= this.waypoints.length) {
                nextIdx = (this.loopingEnabled || this.isPathClosed) ? 0 : this.waypoints.length - 1;
            }
            const nextWp = this.waypoints[nextIdx];
            if (nextWp && nextWp.id !== arrivedWp.id) {
                this.targetWaypointId = nextWp.id;
            }

            // Command progression
            if (this.commands && this.commands[this.currentCommandIndex]) {
                const cmd = this.commands[this.currentCommandIndex];
                if (cmd && arrivedWp.id === cmd.id) {
                    this.currentCommandIndex++;
                }
            }
        }
    }

    /** @private */
    _initializeWaypointTracking() {
        let lastIdx = 0;
        if (this.lastWaypointId) {
            const found = this.waypoints.findIndex(wp => wp.id === this.lastWaypointId);
            if (found !== -1) lastIdx = found;
        } else {
            this.lastWaypointId = this.waypoints[0].id;
        }

        let nextIdx = lastIdx + 1;
        if (nextIdx >= this.waypoints.length) {
            nextIdx = (this.loopingEnabled || this.isPathClosed) ? 0 : this.waypoints.length - 1;
        }
        this.targetWaypointId = this.waypoints[nextIdx].id;
    }

    /** Reset the follower state */
    reset() {
        this.path = [];
        this.pathIndex = 0;
        this.isFollowing = false;
        this._lastCurveDot = 1.0;
        this._prevPathIndex = 0;
        this.targetWaypointId = null;
        this.lastWaypointId = null;
        this.waypoints = [];
        this.pathSegmentIndices = [];
        this.commands = [];
        this.currentCommandIndex = 0;
    }

    /** @returns {string} */
    getState() {
        if (!this.isFollowing) return FollowState.IDLE;
        if (this.pathIndex >= this.path.length && !this.loopingEnabled && !this.isPathClosed) {
            return FollowState.ARRIVED;
        }
        return FollowState.FOLLOWING;
    }
}
