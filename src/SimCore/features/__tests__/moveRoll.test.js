import { describe, it, expect, beforeEach } from 'vitest';
import { MoveRollModule, MOVE_ROLL_ID, MOVE_ROLL_LANE } from '../modules/MOVE_ROLL.js';
import { MockTerrainQuery } from '../../physics/TerrainQuery.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

/**
 * Create a unit with a straight-line path for testing
 */
function createUnitOnPath(waypoints, speed = 10) {
    const unit = new UnitModel({ id: 'test-unit-1' });
    unit.speed = speed;
    unit.position = { x: 0, y: 0, z: 0 };
    unit.waypoints = waypoints;
    unit.pathIndex = 0;
    unit.isFollowingPath = true;
    return unit;
}

describe('MOVE_ROLL module metadata', () => {
    it('exports correct feature ID', () => {
        expect(MOVE_ROLL_ID).toBe('MOVE_ROLL');
    });

    it('exports correct lane', () => {
        expect(MOVE_ROLL_LANE).toBe('LOCOMOTION');
    });
});

describe('MoveRollModule', () => {
    let mod;

    beforeEach(() => {
        mod = new MoveRollModule();
    });

    describe('initial state', () => {
        it('starts in STOPPED state', () => {
            expect(mod.getState()).toBe('STOPPED');
        });
    });

    describe('flat terrain (band 0) — full speed', () => {
        it('moves unit at full speed along path', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            const result = mod.tick(unit, terrain, 1.0); // 1 second tick

            expect(result.state).toBe('ROLLING');
            expect(result.speedMultiplier).toBe(1.0);
            expect(result.distanceMoved).toBeCloseTo(10, 4);
            expect(unit.position.x).toBeCloseTo(10, 4);
            expect(unit.currentSpeed).toBe(10);
        });

        it('moves correct distance over multiple ticks', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            // 5 ticks at dt=0.05 (standard 20Hz)
            for (let i = 0; i < 5; i++) {
                mod.tick(unit, terrain, 0.05);
            }

            // 10 speed * 0.05 * 5 = 2.5 units
            expect(unit.position.x).toBeCloseTo(2.5, 4);
        });

        it('does not overshoot waypoint', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([{ x: 3, y: 0, z: 0 }], 10);

            // 10 speed * 1.0 dt = 10 units, but target is only 3 units away
            const result = mod.tick(unit, terrain, 1.0);

            expect(result.distanceMoved).toBeCloseTo(3, 4);
            expect(unit.position.x).toBeCloseTo(3, 4);
        });
    });

    describe('slope band 1 (10-40°) — penalty speed', () => {
        it('reduces speed proportionally at 25 degrees', () => {
            // 25° → multiplier = lerp(1.0, 0.3, (25-10)/30) = lerp(1.0, 0.3, 0.5) = 0.65
            const terrain = new MockTerrainQuery({ slopeBetween: 25 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('ROLLING');
            expect(result.speedMultiplier).toBeCloseTo(0.65, 4);
            expect(result.distanceMoved).toBeCloseTo(6.5, 4);
            expect(unit.currentSpeed).toBeCloseTo(6.5, 4);
        });

        it('reduces speed at 40 degrees (boundary)', () => {
            // 40° → multiplier = 0.3
            const terrain = new MockTerrainQuery({ slopeBetween: 40 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('ROLLING');
            expect(result.speedMultiplier).toBeCloseTo(0.3, 4);
            expect(result.distanceMoved).toBeCloseTo(3.0, 4);
        });
    });

    describe('slope band 2 (40-60°) — critical speed', () => {
        it('enters STALLING at 50 degrees', () => {
            // 50° → multiplier = lerp(0.3, 0.05, (50-40)/20) = lerp(0.3, 0.05, 0.5) = 0.175
            const terrain = new MockTerrainQuery({ slopeBetween: 50 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('STALLING');
            expect(result.speedMultiplier).toBeCloseTo(0.175, 4);
            expect(result.distanceMoved).toBeCloseTo(1.75, 4);
        });

        it('barely moves at 60 degrees', () => {
            // 60° → multiplier = 0.05
            const terrain = new MockTerrainQuery({ slopeBetween: 60 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('STALLING');
            expect(result.speedMultiplier).toBeCloseTo(0.05, 4);
            expect(result.distanceMoved).toBeCloseTo(0.5, 4);
        });
    });

    describe('slope band 3 (>60°) — blocked', () => {
        it('enters BLOCKED state and does not move', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 70 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('BLOCKED');
            expect(result.speedMultiplier).toBe(0.0);
            expect(result.distanceMoved).toBe(0);
            expect(unit.position.x).toBe(0);
            expect(unit.position.y).toBe(0);
            expect(unit.position.z).toBe(0);
            expect(unit.currentSpeed).toBe(0);
        });

        it('remains BLOCKED on subsequent ticks', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 90 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            mod.tick(unit, terrain, 1.0);
            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('BLOCKED');
            expect(result.changed).toBe(false);
            expect(unit.position.x).toBe(0);
        });
    });

    describe('destination reached', () => {
        it('transitions to STOPPED when reaching final waypoint', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([{ x: 5, y: 0, z: 0 }], 10);

            // First tick: move 5 units (clamped to distance), arrive
            mod.tick(unit, terrain, 1.0);
            // pathIndex should have advanced past array length
            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('STOPPED');
            expect(unit.isFollowingPath).toBe(false);
            expect(unit.currentSpeed).toBe(0);
        });

        it('transitions to STOPPED when within arrival threshold', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([{ x: 0.3, y: 0, z: 0 }], 10);

            // Target is within default threshold of 0.5
            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('STOPPED');
            expect(unit.isFollowingPath).toBe(false);
        });
    });

    describe('no path', () => {
        it('stays STOPPED when unit has no waypoints', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = new UnitModel({ id: 'no-path-unit' });
            unit.waypoints = [];
            unit.isFollowingPath = false;

            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('STOPPED');
            expect(result.distanceMoved).toBe(0);
        });

        it('stays STOPPED when isFollowingPath is false', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);
            unit.isFollowingPath = false;

            const result = mod.tick(unit, terrain, 1.0);

            expect(result.state).toBe('STOPPED');
            expect(result.distanceMoved).toBe(0);
        });
    });

    describe('multi-waypoint path', () => {
        it('advances through waypoints sequentially', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([
                { x: 2, y: 0, z: 0 },
                { x: 2, y: 0, z: 4 },
                { x: 2, y: 0, z: 8 }
            ], 10);

            // Tick 1: move toward first waypoint (2 units away), speed 10 → arrives at it
            mod.tick(unit, terrain, 1.0);
            expect(unit.position.x).toBeCloseTo(2, 4);

            // Tick 2: arrival detected, pathIndex advances, starts moving to waypoint 2
            mod.tick(unit, terrain, 1.0);
            expect(unit.pathIndex).toBeGreaterThanOrEqual(1);

            // Keep ticking until done
            for (let i = 0; i < 20; i++) {
                mod.tick(unit, terrain, 0.1);
            }

            expect(unit.isFollowingPath).toBe(false);
            expect(mod.getState()).toBe('STOPPED');
        });
    });

    describe('variable slope terrain', () => {
        it('changes speed as slope varies along path', () => {
            let callCount = 0;
            const terrain = new MockTerrainQuery({
                slopeBetweenFn: () => {
                    callCount++;
                    // First tick: flat, second tick: steep
                    return callCount === 1 ? 0 : 50;
                }
            });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            // First tick: flat terrain → full speed
            const r1 = mod.tick(unit, terrain, 0.1);
            expect(r1.state).toBe('ROLLING');
            expect(r1.speedMultiplier).toBe(1.0);

            // Second tick: critical slope → stalling
            const r2 = mod.tick(unit, terrain, 0.1);
            expect(r2.state).toBe('STALLING');
            expect(r2.changed).toBe(true);
            expect(r2.speedMultiplier).toBeCloseTo(0.175, 4);
        });
    });

    describe('3D movement direction', () => {
        it('moves correctly in all 3 dimensions', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            // Target at (3, 4, 0) → distance = 5
            const unit = createUnitOnPath([{ x: 3, y: 4, z: 0 }], 5);

            const result = mod.tick(unit, terrain, 1.0);

            // 5 speed * 1.0 dt = 5 distance, exactly reaches target
            expect(result.distanceMoved).toBeCloseTo(5, 4);
            expect(unit.position.x).toBeCloseTo(3, 4);
            expect(unit.position.y).toBeCloseTo(4, 4);
            expect(unit.position.z).toBeCloseTo(0, 4);
        });

        it('moves in correct direction on partial tick', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            // Target at (3, 4, 0) → distance = 5, direction = (0.6, 0.8, 0)
            const unit = createUnitOnPath([{ x: 3, y: 4, z: 0 }], 10);

            mod.tick(unit, terrain, 0.1);

            // 10 speed * 0.1 dt = 1 unit in direction (0.6, 0.8, 0)
            expect(unit.position.x).toBeCloseTo(0.6, 4);
            expect(unit.position.y).toBeCloseTo(0.8, 4);
            expect(unit.position.z).toBeCloseTo(0, 4);
        });
    });

    describe('reset', () => {
        it('returns module to STOPPED state', () => {
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([{ x: 100, y: 0, z: 0 }], 10);

            mod.tick(unit, terrain, 1.0);
            expect(mod.getState()).toBe('ROLLING');

            mod.reset();
            expect(mod.getState()).toBe('STOPPED');
        });
    });

    describe('custom arrival threshold', () => {
        it('respects custom threshold', () => {
            const mod2 = new MoveRollModule({ arrivalThreshold: 2.0 });
            const terrain = new MockTerrainQuery({ slopeBetween: 0 });
            const unit = createUnitOnPath([{ x: 1.5, y: 0, z: 0 }], 10);

            // Target is 1.5 units away, threshold is 2.0 → immediately "arrived"
            const result = mod2.tick(unit, terrain, 1.0);

            expect(result.state).toBe('STOPPED');
            expect(unit.isFollowingPath).toBe(false);
        });
    });
});
