/**
 * PathFollower Tests
 *
 * Covers: straight-line following, waypoint arrival, loop paths,
 * tangent speed curves, path completion, and edge cases.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { PathFollower, FollowState } from '../PathFollower.js';

/** Helper: create a simple 3D point */
const pt = (x, y, z = 0) => ({ x, y, z });

/** Helper: distance between two points */
function dist(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

describe('PathFollower', () => {
    let follower;

    beforeEach(() => {
        follower = new PathFollower();
    });

    // ─── Construction & defaults ──────────────────────────────

    describe('construction', () => {
        it('starts in IDLE state', () => {
            expect(follower.getState()).toBe(FollowState.IDLE);
        });

        it('has empty path by default', () => {
            expect(follower.path).toEqual([]);
            expect(follower.pathIndex).toBe(0);
            expect(follower.isFollowing).toBe(false);
        });

        it('looping disabled by default', () => {
            expect(follower.loopingEnabled).toBe(false);
            expect(follower.isPathClosed).toBe(false);
        });
    });

    // ─── setPath ──────────────────────────────────────────────

    describe('setPath', () => {
        it('sets path and marks following', () => {
            follower.setPath([pt(0, 0), pt(10, 0)]);
            expect(follower.isFollowing).toBe(true);
            expect(follower.path).toHaveLength(2);
            expect(follower.pathIndex).toBe(0);
        });

        it('null path results in IDLE', () => {
            follower.setPath(null);
            expect(follower.isFollowing).toBeFalsy();
        });

        it('empty path results in IDLE', () => {
            follower.setPath([]);
            expect(follower.isFollowing).toBe(false);
        });

        it('loop option sets loopingEnabled', () => {
            follower.setPath([pt(0, 0), pt(10, 0)], { loop: true });
            expect(follower.loopingEnabled).toBe(true);
        });

        it('closed option sets isPathClosed', () => {
            follower.setPath([pt(0, 0), pt(10, 0)], { closed: true });
            expect(follower.isPathClosed).toBe(true);
        });

        it('resets internal state on new path', () => {
            follower.setPath([pt(0, 0), pt(10, 0)]);
            const pos = pt(0, 0);
            follower.advance(pos, 5);
            expect(follower.pathIndex).toBeGreaterThan(0);

            follower.setPath([pt(0, 0), pt(20, 0)]);
            expect(follower.pathIndex).toBe(0);
            expect(follower._lastCurveDot).toBe(1.0);
        });
    });

    // ─── advance: straight-line following ─────────────────────

    describe('advance: straight-line', () => {
        it('moves toward first path point', () => {
            follower.setPath([pt(10, 0), pt(20, 0)]);
            const pos = pt(0, 0);
            const result = follower.advance(pos, 5);

            expect(result.state).toBe(FollowState.FOLLOWING);
            expect(pos.x).toBeCloseTo(5, 5);
            expect(pos.y).toBeCloseTo(0, 5);
        });

        it('reaches exact path point when distance matches', () => {
            follower.setPath([pt(10, 0)]);
            const pos = pt(0, 0);
            follower.advance(pos, 10);

            expect(pos.x).toBeCloseTo(10, 5);
            expect(pos.y).toBeCloseTo(0, 5);
        });

        it('overshooting continues to next point', () => {
            follower.setPath([pt(5, 0), pt(15, 0)]);
            const pos = pt(0, 0);
            follower.advance(pos, 8);

            // Should pass pt(5,0) and continue 3 units toward pt(15,0)
            expect(pos.x).toBeCloseTo(8, 5);
        });

        it('returns distance moved', () => {
            follower.setPath([pt(10, 0)]);
            const pos = pt(0, 0);
            const result = follower.advance(pos, 5);

            expect(result.distanceMoved).toBeCloseTo(5, 5);
        });

        it('follows 3D path', () => {
            follower.setPath([pt(0, 0, 10), pt(0, 0, 20)]);
            const pos = pt(0, 0, 0);
            follower.advance(pos, 10);

            expect(pos.z).toBeCloseTo(10, 5);
        });
    });

    // ─── advance: path completion ─────────────────────────────

    describe('advance: path completion', () => {
        it('arrives when reaching end of path', () => {
            follower.setPath([pt(5, 0)]);
            const pos = pt(0, 0);
            const result = follower.advance(pos, 10);

            expect(result.state).toBe(FollowState.ARRIVED);
            expect(pos.x).toBeCloseTo(5, 5);
        });

        it('ARRIVED stops further movement', () => {
            follower.setPath([pt(5, 0)]);
            const pos = pt(0, 0);
            follower.advance(pos, 10); // arrives

            const result2 = follower.advance(pos, 10);
            expect(result2.state).toBe(FollowState.IDLE);
            expect(result2.distanceMoved).toBe(0);
        });

        it('multi-point path completes after all points', () => {
            follower.setPath([pt(3, 0), pt(6, 0), pt(10, 0)]);
            const pos = pt(0, 0);
            const result = follower.advance(pos, 20);

            expect(result.state).toBe(FollowState.ARRIVED);
            expect(pos.x).toBeCloseTo(10, 5);
        });

        it('distanceMoved is capped when path ends early', () => {
            follower.setPath([pt(5, 0)]);
            const pos = pt(0, 0);
            const result = follower.advance(pos, 100);

            expect(result.distanceMoved).toBeCloseTo(5, 5);
        });
    });

    // ─── advance: no-op scenarios ────────────────────────────

    describe('advance: no-op scenarios', () => {
        it('IDLE when not following', () => {
            const pos = pt(0, 0);
            const result = follower.advance(pos, 10);
            expect(result.state).toBe(FollowState.IDLE);
            expect(result.distanceMoved).toBe(0);
        });

        it('zero moveDistance stays in place', () => {
            follower.setPath([pt(10, 0)]);
            const pos = pt(5, 0);
            const result = follower.advance(pos, 0);

            expect(pos.x).toBeCloseTo(5, 5);
            expect(result.distanceMoved).toBe(0);
        });

        it('handles position already at target', () => {
            follower.setPath([pt(0, 0), pt(10, 0)]);
            const pos = pt(0, 0);
            const result = follower.advance(pos, 0.001);

            // Should advance past first point (distance=0) and move tiny bit toward second
            expect(result.state).toBe(FollowState.FOLLOWING);
        });
    });

    // ─── advance: loop paths ────────────────────────────────

    describe('advance: loop paths', () => {
        it('looping path wraps around', () => {
            follower.setPath([pt(0, 0), pt(10, 0)], { loop: true });
            const pos = pt(0, 0);

            // Move to end of path
            follower.advance(pos, 10);
            expect(follower.isFollowing).toBe(true);

            // Should wrap around
            follower.advance(pos, 5);
            expect(follower.isFollowing).toBe(true);
        });

        it('closed path wraps around', () => {
            follower.setPath([pt(0, 0), pt(10, 0)], { closed: true });
            const pos = pt(0, 0);

            follower.advance(pos, 10);
            expect(follower.isFollowing).toBe(true);
        });

        it('non-loop path stops at end', () => {
            follower.setPath([pt(0, 0), pt(10, 0)]);
            const pos = pt(0, 0);

            const result = follower.advance(pos, 15);
            expect(result.state).toBe(FollowState.ARRIVED);
            expect(follower.isFollowing).toBe(false);
        });
    });

    // ─── computeTangentSpeed ────────────────────────────────

    describe('computeTangentSpeed', () => {
        it('returns 1.0 for empty/short path', () => {
            expect(follower.computeTangentSpeed(5)).toBe(1.0);

            follower.setPath([pt(0, 0)]);
            expect(follower.computeTangentSpeed(5)).toBe(1.0);
        });

        it('returns 1.0 for straight path', () => {
            // Perfectly straight — current and future tangent align
            follower.setPath([
                pt(0, 0), pt(10, 0), pt(20, 0), pt(30, 0),
                pt(40, 0), pt(50, 0), pt(60, 0)
            ]);
            const factor = follower.computeTangentSpeed(5);
            expect(factor).toBeCloseTo(1.0, 1);
        });

        it('slows for sharp turn', () => {
            // Sharp 90-degree turn — speed=1 gives lookAhead=3 which reaches the corner
            follower.setPath([
                pt(0, 0), pt(1, 0), pt(2, 0),
                pt(2, 1), pt(2, 2), pt(2, 3)
            ]);
            const factor = follower.computeTangentSpeed(1);
            expect(factor).toBeLessThan(1.0);
        });

        it('returns at least 0.1', () => {
            // U-turn: dot product near -1
            follower.setPath([
                pt(0, 0), pt(5, 0), pt(5, 0.1), pt(0, 0.1)
            ]);
            const factor = follower.computeTangentSpeed(5);
            expect(factor).toBeGreaterThanOrEqual(0.1);
        });

        it('factor between 0.1 and 1.0', () => {
            follower.setPath([
                pt(0, 0), pt(5, 0), pt(8, 3), pt(8, 8)
            ]);
            const factor = follower.computeTangentSpeed(5);
            expect(factor).toBeGreaterThanOrEqual(0.1);
            expect(factor).toBeLessThanOrEqual(1.0);
        });

        it('returns 1.0 at end of path', () => {
            follower.setPath([pt(0, 0), pt(10, 0)]);
            follower.pathIndex = 1; // at last point
            const factor = follower.computeTangentSpeed(5);
            expect(factor).toBe(1.0);
        });
    });

    // ─── Waypoint arrival ───────────────────────────────────

    describe('waypoint arrival', () => {
        it('detects waypoint arrival during advance', () => {
            follower.setPath([pt(0, 0), pt(5, 0), pt(10, 0), pt(15, 0)]);
            follower.waypoints = [
                { id: 'wp-start' },
                { id: 'wp-mid' },
                { id: 'wp-end' }
            ];
            follower.pathSegmentIndices = [0, 2, 3];
            follower.targetWaypointId = 'wp-mid';
            follower.lastWaypointId = 'wp-start';

            const pos = pt(0, 0);
            const result = follower.advance(pos, 12);

            expect(result.arrivedWaypoints).toContain('wp-mid');
        });

        it('returns empty arrivedWaypoints when no waypoints', () => {
            follower.setPath([pt(0, 0), pt(10, 0)]);
            const pos = pt(0, 0);
            const result = follower.advance(pos, 5);
            expect(result.arrivedWaypoints).toEqual([]);
        });

        it('advances target to next waypoint after arrival', () => {
            follower.setPath([pt(0, 0), pt(5, 0), pt(10, 0), pt(15, 0), pt(20, 0)]);
            follower.waypoints = [
                { id: 'wp-a' },
                { id: 'wp-b' },
                { id: 'wp-c' }
            ];
            follower.pathSegmentIndices = [0, 2, 4];
            follower.targetWaypointId = 'wp-b';
            follower.lastWaypointId = 'wp-a';

            const pos = pt(0, 0);
            follower.advance(pos, 12);

            expect(follower.lastWaypointId).toBe('wp-b');
            expect(follower.targetWaypointId).toBe('wp-c');
        });

        it('command index advances on waypoint matching command', () => {
            follower.setPath([pt(0, 0), pt(5, 0), pt(10, 0), pt(20, 0)]);
            follower.waypoints = [{ id: 'cmd-1' }, { id: 'cmd-2' }];
            follower.pathSegmentIndices = [1, 3];
            follower.targetWaypointId = 'cmd-1';
            follower.lastWaypointId = null;
            follower.commands = [{ id: 'cmd-1' }, { id: 'cmd-2' }];
            follower.currentCommandIndex = 0;

            const pos = pt(0, 0);
            // Move 7 units — crosses pathIndex 1 (cmd-1) but NOT pathIndex 3 (cmd-2)
            follower.advance(pos, 7);

            expect(follower.currentCommandIndex).toBe(1);
        });
    });

    // ─── Waypoint tracking initialization ─────────────────────

    describe('waypoint tracking initialization', () => {
        it('initializes target on first advance with waypoints', () => {
            follower.setPath([pt(0, 0), pt(5, 0), pt(10, 0)]);
            follower.waypoints = [{ id: 'wp-a' }, { id: 'wp-b' }];
            follower.pathSegmentIndices = [0, 2];
            // no targetWaypointId set — should auto-init

            const pos = pt(0, 0);
            follower.advance(pos, 1);

            expect(follower.targetWaypointId).toBe('wp-b');
            expect(follower.lastWaypointId).toBe('wp-a');
        });

        it('uses lastWaypointId if already set', () => {
            follower.setPath([pt(0, 0), pt(5, 0), pt(10, 0), pt(15, 0)]);
            follower.waypoints = [{ id: 'wp-a' }, { id: 'wp-b' }, { id: 'wp-c' }];
            follower.pathSegmentIndices = [0, 2, 3];
            follower.lastWaypointId = 'wp-b';

            const pos = pt(0, 0);
            follower.advance(pos, 1);

            expect(follower.targetWaypointId).toBe('wp-c');
        });
    });

    // ─── reset ──────────────────────────────────────────────

    describe('reset', () => {
        it('resets all state to defaults', () => {
            follower.setPath([pt(0, 0), pt(10, 0)], { loop: true });
            follower.waypoints = [{ id: 'wp1' }];
            follower.commands = [{ id: 'cmd1' }];
            follower.currentCommandIndex = 3;
            follower.targetWaypointId = 'wp1';
            follower.lastWaypointId = 'wp0';

            follower.reset();

            expect(follower.path).toEqual([]);
            expect(follower.pathIndex).toBe(0);
            expect(follower.isFollowing).toBe(false);
            expect(follower._lastCurveDot).toBe(1.0);
            expect(follower._prevPathIndex).toBe(0);
            expect(follower.targetWaypointId).toBeNull();
            expect(follower.lastWaypointId).toBeNull();
            expect(follower.waypoints).toEqual([]);
            expect(follower.pathSegmentIndices).toEqual([]);
            expect(follower.commands).toEqual([]);
            expect(follower.currentCommandIndex).toBe(0);
        });

        it('IDLE after reset', () => {
            follower.setPath([pt(0, 0), pt(10, 0)]);
            follower.reset();
            expect(follower.getState()).toBe(FollowState.IDLE);
        });
    });

    // ─── getState ───────────────────────────────────────────

    describe('getState', () => {
        it('IDLE when not following', () => {
            expect(follower.getState()).toBe(FollowState.IDLE);
        });

        it('FOLLOWING when active', () => {
            follower.setPath([pt(0, 0), pt(10, 0)]);
            expect(follower.getState()).toBe(FollowState.FOLLOWING);
        });

        it('ARRIVED when path exhausted without loop', () => {
            follower.setPath([pt(5, 0)]);
            follower.pathIndex = 1; // past end
            expect(follower.getState()).toBe(FollowState.ARRIVED);
        });

        it('FOLLOWING when path exhausted with loop', () => {
            follower.setPath([pt(5, 0)], { loop: true });
            follower.pathIndex = 1;
            expect(follower.getState()).toBe(FollowState.FOLLOWING);
        });
    });

    // ─── Edge cases ─────────────────────────────────────────

    describe('edge cases', () => {
        it('single-point path: arrives immediately', () => {
            follower.setPath([pt(5, 0)]);
            const pos = pt(5, 0);
            const result = follower.advance(pos, 1);

            expect(result.state).toBe(FollowState.ARRIVED);
        });

        it('handles very long paths without infinite loop', () => {
            const path = [];
            for (let i = 0; i <= 200; i++) {
                path.push(pt(i, 0));
            }
            follower.setPath(path);
            const pos = pt(0, 0);
            // maxIterations=100 in advance(), each point is 1 unit apart
            // so at most ~100 points traversed per call
            const result = follower.advance(pos, 150);

            expect(result.state).toBe(FollowState.FOLLOWING);
            expect(pos.x).toBeLessThanOrEqual(150);
            expect(pos.x).toBeGreaterThan(50); // substantial progress
        });

        it('very small moveDistance makes progress', () => {
            follower.setPath([pt(10, 0)]);
            const pos = pt(0, 0);
            follower.advance(pos, 0.001);
            expect(pos.x).toBeCloseTo(0.001, 5);
        });

        it('identical consecutive points do not cause issues', () => {
            follower.setPath([pt(5, 0), pt(5, 0), pt(10, 0)]);
            const pos = pt(0, 0);
            const result = follower.advance(pos, 8);
            expect(result.state).toBe(FollowState.FOLLOWING);
            expect(pos.x).toBeCloseTo(8, 1);
        });

        it('iteration limit prevents infinite loop on degenerate path', () => {
            // All points at same position — could loop forever without guard
            const path = Array.from({ length: 200 }, () => pt(0, 0));
            follower.setPath(path, { loop: true });
            const pos = pt(0, 0);
            const result = follower.advance(pos, 10);
            // Should terminate without hanging
            expect(result).toBeDefined();
        });

        it('diagonal path tracks correctly', () => {
            follower.setPath([pt(10, 10, 10)]);
            const pos = pt(0, 0, 0);
            const segLen = Math.sqrt(300); // ~17.32
            follower.advance(pos, segLen);

            expect(pos.x).toBeCloseTo(10, 3);
            expect(pos.y).toBeCloseTo(10, 3);
            expect(pos.z).toBeCloseTo(10, 3);
        });
    });

    // ─── FollowState enum ───────────────────────────────────

    describe('FollowState enum', () => {
        it('has IDLE, FOLLOWING, ARRIVED', () => {
            expect(FollowState.IDLE).toBe('IDLE');
            expect(FollowState.FOLLOWING).toBe('FOLLOWING');
            expect(FollowState.ARRIVED).toBe('ARRIVED');
        });
    });
});
