import { describe, it, expect, beforeEach } from 'vitest';
import { MovementStateMachine, MOVEMENT_STATES } from '../MovementStateMachine.js';

describe('MovementStateMachine', () => {
    let msm;

    beforeEach(() => {
        msm = new MovementStateMachine();
    });

    describe('initial state', () => {
        it('starts in STOPPED state', () => {
            expect(msm.getState()).toBe('STOPPED');
        });
    });

    describe('MOVEMENT_STATES constants', () => {
        it('has all 5 states', () => {
            expect(MOVEMENT_STATES.STOPPED).toBe('STOPPED');
            expect(MOVEMENT_STATES.ROLLING).toBe('ROLLING');
            expect(MOVEMENT_STATES.STALLING).toBe('STALLING');
            expect(MOVEMENT_STATES.SLIDING).toBe('SLIDING');
            expect(MOVEMENT_STATES.BLOCKED).toBe('BLOCKED');
        });

        it('is frozen', () => {
            expect(Object.isFrozen(MOVEMENT_STATES)).toBe(true);
        });
    });

    describe('STOPPED → ROLLING', () => {
        it('transitions when move command on flat terrain', () => {
            const result = msm.update({
                hasTarget: true,
                slopeAngle: 5,
                atDestination: false
            });

            expect(result.state).toBe('ROLLING');
            expect(result.changed).toBe(true);
            expect(result.speedMultiplier).toBe(1.0);
        });

        it('transitions when move command on penalty slope', () => {
            const result = msm.update({
                hasTarget: true,
                slopeAngle: 25,
                atDestination: false
            });

            expect(result.state).toBe('ROLLING');
            expect(result.changed).toBe(true);
            expect(result.speedMultiplier).toBeCloseTo(0.65, 4);
        });
    });

    describe('STOPPED → STALLING', () => {
        it('transitions when move command on critical slope', () => {
            const result = msm.update({
                hasTarget: true,
                slopeAngle: 50,
                atDestination: false
            });

            expect(result.state).toBe('STALLING');
            expect(result.changed).toBe(true);
            expect(result.speedMultiplier).toBeCloseTo(0.175, 4);
        });
    });

    describe('STOPPED → BLOCKED', () => {
        it('transitions when move command on blocked slope', () => {
            const result = msm.update({
                hasTarget: true,
                slopeAngle: 70,
                atDestination: false
            });

            expect(result.state).toBe('BLOCKED');
            expect(result.changed).toBe(true);
            expect(result.speedMultiplier).toBe(0.0);
        });
    });

    describe('ROLLING → STALLING', () => {
        it('transitions when entering critical slope band', () => {
            msm.update({ hasTarget: true, slopeAngle: 5, atDestination: false });
            expect(msm.getState()).toBe('ROLLING');

            const result = msm.update({
                hasTarget: true,
                slopeAngle: 50,
                atDestination: false
            });

            expect(result.state).toBe('STALLING');
            expect(result.changed).toBe(true);
        });
    });

    describe('ROLLING → BLOCKED', () => {
        it('transitions when entering blocked slope', () => {
            msm.update({ hasTarget: true, slopeAngle: 5, atDestination: false });
            expect(msm.getState()).toBe('ROLLING');

            const result = msm.update({
                hasTarget: true,
                slopeAngle: 65,
                atDestination: false
            });

            expect(result.state).toBe('BLOCKED');
            expect(result.changed).toBe(true);
            expect(result.speedMultiplier).toBe(0.0);
        });
    });

    describe('STALLING → ROLLING', () => {
        it('transitions when slope improves to flat/penalty band', () => {
            msm.update({ hasTarget: true, slopeAngle: 50, atDestination: false });
            expect(msm.getState()).toBe('STALLING');

            const result = msm.update({
                hasTarget: true,
                slopeAngle: 15,
                atDestination: false
            });

            expect(result.state).toBe('ROLLING');
            expect(result.changed).toBe(true);
        });
    });

    describe('STALLING → BLOCKED', () => {
        it('transitions when slope worsens to blocked', () => {
            msm.update({ hasTarget: true, slopeAngle: 50, atDestination: false });
            expect(msm.getState()).toBe('STALLING');

            const result = msm.update({
                hasTarget: true,
                slopeAngle: 70,
                atDestination: false
            });

            expect(result.state).toBe('BLOCKED');
            expect(result.changed).toBe(true);
        });
    });

    describe('BLOCKED → ROLLING (path reroute)', () => {
        it('transitions when slope becomes traversable', () => {
            msm.update({ hasTarget: true, slopeAngle: 70, atDestination: false });
            expect(msm.getState()).toBe('BLOCKED');

            const result = msm.update({
                hasTarget: true,
                slopeAngle: 5,
                atDestination: false
            });

            expect(result.state).toBe('ROLLING');
            expect(result.changed).toBe(true);
            expect(result.speedMultiplier).toBe(1.0);
        });
    });

    describe('Any → STOPPED', () => {
        it('ROLLING → STOPPED when destination reached', () => {
            msm.update({ hasTarget: true, slopeAngle: 5, atDestination: false });
            expect(msm.getState()).toBe('ROLLING');

            const result = msm.update({
                hasTarget: true,
                slopeAngle: 5,
                atDestination: true
            });

            expect(result.state).toBe('STOPPED');
            expect(result.changed).toBe(true);
            expect(result.speedMultiplier).toBe(0.0);
        });

        it('STALLING → STOPPED when target cancelled', () => {
            msm.update({ hasTarget: true, slopeAngle: 50, atDestination: false });
            expect(msm.getState()).toBe('STALLING');

            const result = msm.update({
                hasTarget: false,
                slopeAngle: 50,
                atDestination: false
            });

            expect(result.state).toBe('STOPPED');
            expect(result.changed).toBe(true);
        });

        it('BLOCKED → STOPPED when target cancelled', () => {
            msm.update({ hasTarget: true, slopeAngle: 70, atDestination: false });
            expect(msm.getState()).toBe('BLOCKED');

            const result = msm.update({
                hasTarget: false,
                slopeAngle: 70,
                atDestination: false
            });

            expect(result.state).toBe('STOPPED');
            expect(result.changed).toBe(true);
        });
    });

    describe('no-change reporting', () => {
        it('reports changed: false when state stays the same', () => {
            msm.update({ hasTarget: true, slopeAngle: 5, atDestination: false });

            const result = msm.update({
                hasTarget: true,
                slopeAngle: 8,
                atDestination: false
            });

            expect(result.state).toBe('ROLLING');
            expect(result.changed).toBe(false);
        });

        it('reports changed: false for repeated STOPPED', () => {
            const result = msm.update({
                hasTarget: false,
                slopeAngle: 0,
                atDestination: false
            });

            expect(result.state).toBe('STOPPED');
            expect(result.changed).toBe(false);
        });
    });

    describe('reset', () => {
        it('returns to STOPPED state', () => {
            msm.update({ hasTarget: true, slopeAngle: 5, atDestination: false });
            expect(msm.getState()).toBe('ROLLING');

            msm.reset();
            expect(msm.getState()).toBe('STOPPED');
        });
    });

    describe('full chain: STOPPED → ROLLING → STALLING → BLOCKED', () => {
        it('follows the chain as slope increases', () => {
            // Start STOPPED
            expect(msm.getState()).toBe('STOPPED');

            // Move on flat ground → ROLLING
            msm.update({ hasTarget: true, slopeAngle: 5, atDestination: false });
            expect(msm.getState()).toBe('ROLLING');

            // Slope increases to penalty → still ROLLING
            msm.update({ hasTarget: true, slopeAngle: 30, atDestination: false });
            expect(msm.getState()).toBe('ROLLING');

            // Slope increases to critical → STALLING
            msm.update({ hasTarget: true, slopeAngle: 50, atDestination: false });
            expect(msm.getState()).toBe('STALLING');

            // Slope increases to blocked → BLOCKED
            msm.update({ hasTarget: true, slopeAngle: 70, atDestination: false });
            expect(msm.getState()).toBe('BLOCKED');

            // Reroute to flat → ROLLING again
            msm.update({ hasTarget: true, slopeAngle: 5, atDestination: false });
            expect(msm.getState()).toBe('ROLLING');

            // Arrive at destination → STOPPED
            msm.update({ hasTarget: true, slopeAngle: 5, atDestination: true });
            expect(msm.getState()).toBe('STOPPED');
        });
    });
});
