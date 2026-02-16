/**
 * MovementStateMachine - Unit movement state management
 *
 * States:
 *   STOPPED  — not moving, no target
 *   ROLLING  — moving normally (slope band 0 or 1)
 *   STALLING — moving very slowly (slope band 2, critical)
 *   SLIDING  — losing traction, sliding downhill (future use)
 *   BLOCKED  — cannot move (slope band 3, >60°)
 *
 * NO Three.js or rendering dependencies.
 */

import { getSlopeBand, getSlopeSpeedMultiplier } from './SlopePhysics.js';

/**
 * Valid movement states
 */
export const MOVEMENT_STATES = Object.freeze({
    STOPPED: 'STOPPED',
    ROLLING: 'ROLLING',
    STALLING: 'STALLING',
    SLIDING: 'SLIDING',
    BLOCKED: 'BLOCKED'
});

export class MovementStateMachine {
    constructor() {
        /** @type {string} */
        this.state = MOVEMENT_STATES.STOPPED;
    }

    /**
     * Get current state
     * @returns {string}
     */
    getState() {
        return this.state;
    }

    /**
     * Update state based on current conditions
     * @param {Object} context
     * @param {boolean} context.hasTarget - Whether the unit has a movement target
     * @param {number} context.slopeAngle - Current slope angle in degrees
     * @param {boolean} context.atDestination - Whether the unit has reached its destination
     * @returns {{ state: string, changed: boolean, speedMultiplier: number }}
     */
    update(context) {
        const { hasTarget, slopeAngle, atDestination } = context;
        const prevState = this.state;

        // Destination reached or no target → STOPPED
        if (atDestination || !hasTarget) {
            this.state = MOVEMENT_STATES.STOPPED;
            return {
                state: this.state,
                changed: prevState !== this.state,
                speedMultiplier: 0.0
            };
        }

        // Has target, determine state from slope band
        const band = getSlopeBand(slopeAngle);
        const multiplier = getSlopeSpeedMultiplier(slopeAngle);

        switch (band) {
            case 0: // FLAT
            case 1: // PENALTY
                this.state = MOVEMENT_STATES.ROLLING;
                break;
            case 2: // CRITICAL
                this.state = MOVEMENT_STATES.STALLING;
                break;
            case 3: // BLOCKED
                this.state = MOVEMENT_STATES.BLOCKED;
                break;
        }

        return {
            state: this.state,
            changed: prevState !== this.state,
            speedMultiplier: multiplier
        };
    }

    /**
     * Reset to STOPPED state
     */
    reset() {
        this.state = MOVEMENT_STATES.STOPPED;
    }
}
