/**
 * MOVE_ROLL Feature Module - Core Locomotion
 *
 * Moves a unit along its path each simulation tick, applying slope-based
 * speed modifiers. Uses MovementStateMachine for state tracking and
 * TerrainQuery for slope data.
 *
 * Lane: LOCOMOTION (mutually exclusive with other LOCOMOTION features)
 *
 * NO Three.js or rendering dependencies.
 */

import { getSlopeSpeedMultiplier } from '../../physics/SlopePhysics.js';
import { MovementStateMachine, MOVEMENT_STATES } from '../../physics/MovementStateMachine.js';

/** Feature metadata */
export const MOVE_ROLL_ID = 'MOVE_ROLL';
export const MOVE_ROLL_LANE = 'LOCOMOTION';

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

/**
 * Compute vector length
 * @param {{x:number,y:number,z:number}} v
 * @returns {number}
 */
function length3D(v) {
    return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

/**
 * MoveRollModule - Per-unit locomotion feature
 *
 * Each unit that has the MOVE_ROLL feature gets one of these.
 * The module owns the MovementStateMachine for the unit and
 * advances the unit along its path each tick.
 */
export class MoveRollModule {
    /**
     * @param {Object} [options]
     * @param {number} [options.arrivalThreshold=0.5] - Distance threshold to consider waypoint reached
     */
    constructor(options = {}) {
        /** @type {MovementStateMachine} */
        this.stateMachine = new MovementStateMachine();

        /** @type {number} Distance to consider "arrived" at a waypoint */
        this.arrivalThreshold = options.arrivalThreshold ?? 0.5;
    }

    /**
     * Get the current movement state
     * @returns {string} One of MOVEMENT_STATES
     */
    getState() {
        return this.stateMachine.getState();
    }

    /**
     * Advance the unit along its path for one simulation tick.
     *
     * @param {import('../../domain/UnitModel.js').UnitModel} unit - The unit model to move
     * @param {import('../../physics/TerrainQuery.js').TerrainQuery} terrain - Terrain query interface
     * @param {number} dt - Time delta in seconds (fixed timestep, e.g. 0.05)
     * @returns {{ state: string, changed: boolean, speedMultiplier: number, distanceMoved: number }}
     */
    tick(unit, terrain, dt) {
        const path = unit.waypoints;
        const hasPath = path && path.length > 0 && unit.isFollowingPath;
        const pathIdx = unit.pathIndex;

        // No path or path exhausted → STOPPED
        if (!hasPath || pathIdx >= path.length) {
            const result = this.stateMachine.update({
                hasTarget: false,
                slopeAngle: 0,
                atDestination: true
            });
            unit.currentSpeed = 0;
            unit.isFollowingPath = false;
            return { ...result, distanceMoved: 0 };
        }

        const target = path[pathIdx];
        const pos = unit.position;
        const dist = distance3D(pos, target);

        // Check if we've arrived at this waypoint
        if (dist <= this.arrivalThreshold) {
            unit.pathIndex++;

            // Check if path is complete
            if (unit.pathIndex >= path.length) {
                const result = this.stateMachine.update({
                    hasTarget: false,
                    slopeAngle: 0,
                    atDestination: true
                });
                unit.currentSpeed = 0;
                unit.isFollowingPath = false;
                return { ...result, distanceMoved: 0 };
            }

            // Recurse to process next waypoint immediately
            return this.tick(unit, terrain, dt);
        }

        // Query slope between current position and target
        const slopeAngle = terrain.getSlopeBetween(
            pos.x, pos.y, pos.z,
            target.x, target.y, target.z
        );

        // Update state machine
        const result = this.stateMachine.update({
            hasTarget: true,
            slopeAngle,
            atDestination: false
        });

        // If blocked, no movement
        if (result.speedMultiplier === 0) {
            unit.currentSpeed = 0;
            return { ...result, distanceMoved: 0 };
        }

        // Calculate effective speed
        const baseSpeed = unit.speed;
        const effectiveSpeed = baseSpeed * result.speedMultiplier;
        unit.currentSpeed = effectiveSpeed;

        // Calculate movement distance this tick
        let moveDist = effectiveSpeed * dt;

        // Clamp to remaining distance (don't overshoot)
        if (moveDist > dist) {
            moveDist = dist;
        }

        // Compute direction vector (unit → target)
        const dirX = (target.x - pos.x) / dist;
        const dirY = (target.y - pos.y) / dist;
        const dirZ = (target.z - pos.z) / dist;

        // Move the unit
        unit.position.x += dirX * moveDist;
        unit.position.y += dirY * moveDist;
        unit.position.z += dirZ * moveDist;

        return { ...result, distanceMoved: moveDist };
    }

    /**
     * Reset the module state (e.g. when unit stops or path is cancelled)
     */
    reset() {
        this.stateMachine.reset();
    }
}
