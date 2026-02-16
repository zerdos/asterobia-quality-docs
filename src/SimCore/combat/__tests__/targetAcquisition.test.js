import { describe, it, expect, beforeEach } from 'vitest';
import { findTarget } from '../TargetAcquisition.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

/**
 * Create a minimal unit for combat tests
 */
function makeUnit(id, playerId, x, y, z, opts = {}) {
    const u = new UnitModel({ id });
    u.playerId = playerId;
    u.position = { x, y, z };
    u.health = opts.health ?? 100;
    u.maxHealth = 100;
    u.shieldLevel = opts.shieldLevel ?? 0;
    u.disabled = opts.disabled ?? false;
    u.effectiveStats = { shot: opts.shotRange ?? 50, move: 100, vision: 100, shield: 0 };
    return u;
}

describe('TargetAcquisition.findTarget', () => {
    describe('basic targeting', () => {
        it('finds the closest hostile unit', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            const enemy1 = makeUnit('e1', 'p2', 30, 0, 0);
            const enemy2 = makeUnit('e2', 'p2', 10, 0, 0);

            const result = findTarget(attacker, [attacker, enemy1, enemy2]);

            expect(result).not.toBeNull();
            expect(result.target.id).toBe('e2');
            expect(result.distance).toBeCloseTo(10, 4);
        });

        it('returns null when no targets in range', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 5 });
            const enemy = makeUnit('e1', 'p2', 50, 0, 0);

            const result = findTarget(attacker, [attacker, enemy]);

            expect(result).toBeNull();
        });

        it('returns null with zero range', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 0 });
            const enemy = makeUnit('e1', 'p2', 1, 0, 0);

            expect(findTarget(attacker, [attacker, enemy])).toBeNull();
        });
    });

    describe('range checking', () => {
        it('includes target exactly at range boundary', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 10 });
            const enemy = makeUnit('e1', 'p2', 10, 0, 0);

            const result = findTarget(attacker, [attacker, enemy]);

            expect(result).not.toBeNull();
            expect(result.target.id).toBe('e1');
        });

        it('excludes target just beyond range', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 10 });
            const enemy = makeUnit('e1', 'p2', 10.01, 0, 0);

            const result = findTarget(attacker, [attacker, enemy]);

            expect(result).toBeNull();
        });

        it('supports rangeOverride option', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 5 });
            const enemy = makeUnit('e1', 'p2', 20, 0, 0);

            // Without override: out of range
            expect(findTarget(attacker, [attacker, enemy])).toBeNull();

            // With override: in range
            const result = findTarget(attacker, [attacker, enemy], null, { rangeOverride: 25 });
            expect(result).not.toBeNull();
            expect(result.target.id).toBe('e1');
        });
    });

    describe('deterministic tiebreaker', () => {
        it('selects lower unit ID when distances are equal', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            const enemy1 = makeUnit('e-bravo', 'p2', 10, 0, 0);
            const enemy2 = makeUnit('e-alpha', 'p2', 10, 0, 0);

            const result = findTarget(attacker, [attacker, enemy1, enemy2]);

            expect(result.target.id).toBe('e-alpha');
        });

        it('produces same result regardless of array order', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            const enemy1 = makeUnit('e-bravo', 'p2', 10, 0, 0);
            const enemy2 = makeUnit('e-alpha', 'p2', 10, 0, 0);

            const r1 = findTarget(attacker, [attacker, enemy1, enemy2]);
            const r2 = findTarget(attacker, [attacker, enemy2, enemy1]);

            expect(r1.target.id).toBe(r2.target.id);
            expect(r1.target.id).toBe('e-alpha');
        });
    });

    describe('friendly fire prevention', () => {
        it('never targets own units', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            const friendly1 = makeUnit('f1', 'p1', 5, 0, 0);
            const friendly2 = makeUnit('f2', 'p1', 3, 0, 0);

            const result = findTarget(attacker, [attacker, friendly1, friendly2]);

            expect(result).toBeNull();
        });

        it('skips friendly even if closer than enemy', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            const friendly = makeUnit('f1', 'p1', 2, 0, 0);
            const enemy = makeUnit('e1', 'p2', 20, 0, 0);

            const result = findTarget(attacker, [attacker, friendly, enemy]);

            expect(result.target.id).toBe('e1');
        });

        it('never targets self', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });

            const result = findTarget(attacker, [attacker]);

            expect(result).toBeNull();
        });
    });

    describe('invalid targets', () => {
        it('skips disabled units', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            const wreck = makeUnit('e1', 'p2', 5, 0, 0, { disabled: true });
            const alive = makeUnit('e2', 'p2', 20, 0, 0);

            const result = findTarget(attacker, [attacker, wreck, alive]);

            expect(result.target.id).toBe('e2');
        });

        it('skips dead units (health <= 0)', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            const dead = makeUnit('e1', 'p2', 5, 0, 0, { health: 0 });
            const alive = makeUnit('e2', 'p2', 30, 0, 0);

            const result = findTarget(attacker, [attacker, dead, alive]);

            expect(result.target.id).toBe('e2');
        });

        it('returns null when all enemies are dead', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            const dead1 = makeUnit('e1', 'p2', 5, 0, 0, { health: 0 });
            const dead2 = makeUnit('e2', 'p2', 10, 0, 0, { disabled: true });

            expect(findTarget(attacker, [attacker, dead1, dead2])).toBeNull();
        });
    });

    describe('3D distance', () => {
        it('calculates distance correctly in 3D', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            // distance = sqrt(3^2 + 4^2 + 0^2) = 5
            const enemy = makeUnit('e1', 'p2', 3, 4, 0);

            const result = findTarget(attacker, [attacker, enemy]);

            expect(result.distance).toBeCloseTo(5, 4);
        });
    });

    describe('empty inputs', () => {
        it('returns null for empty unit list', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            expect(findTarget(attacker, [])).toBeNull();
        });

        it('returns null for attacker-only list', () => {
            const attacker = makeUnit('a1', 'p1', 0, 0, 0, { shotRange: 100 });
            expect(findTarget(attacker, [attacker])).toBeNull();
        });
    });
});
