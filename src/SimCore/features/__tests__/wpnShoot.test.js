/**
 * WPN_SHOOT Feature Module Tests
 *
 * Tests the full combat tick pipeline:
 * target acquisition → cooldown → damage → wreck transition
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { WpnShootModule, WPN_SHOOT_ID, WPN_SHOOT_LANE } from '../modules/WPN_SHOOT.js';
import { StatsEngine } from '../../rules/StatsEngine.js';

// ---------- Helpers ----------

function makeUnit(overrides = {}) {
    return {
        id: overrides.id ?? 'unit-1',
        playerId: overrides.playerId ?? 'player-1',
        position: overrides.position ?? { x: 0, y: 0, z: 0 },
        disabled: overrides.disabled ?? false,
        health: overrides.health ?? 100,
        shieldLevel: overrides.shieldLevel ?? 0,
        effectiveStats: overrides.effectiveStats ?? { WPN_SHOOT: 100 },
        takeDamage(amount) {
            const shieldAbsorb = Math.min(this.shieldLevel, amount);
            this.shieldLevel -= shieldAbsorb;
            const remaining = amount - shieldAbsorb;
            this.health -= remaining;
            if (this.health <= 0) {
                this.health = 0;
                return true; // killed
            }
            return false;
        },
        clearCommands() {},
        isFollowingPath: false,
        currentSpeed: 0,
        speed: 0,
        waypoints: [],
        pathIndex: 0,
        ...overrides
    };
}

function makeEnemy(overrides = {}) {
    return makeUnit({
        id: 'enemy-1',
        playerId: 'player-2',
        position: { x: 5, y: 0, z: 0 },
        effectiveStats: { WPN_SHOOT: 0 },
        ...overrides
    });
}

// ---------- Tests ----------

describe('WPN_SHOOT metadata', () => {
    it('exports correct feature ID', () => {
        expect(WPN_SHOOT_ID).toBe('WPN_SHOOT');
    });

    it('exports correct lane', () => {
        expect(WPN_SHOOT_LANE).toBe('WEAPON');
    });
});

describe('WpnShootModule constructor', () => {
    it('creates with default options', () => {
        const mod = new WpnShootModule();
        expect(mod.shotAllocation).toEqual({
            power: 0.25,
            rate: 0.25,
            range: 0.25,
            accuracy: 0.25
        });
        expect(mod.fireTimers.size).toBe(0);
    });

    it('accepts custom statsEngine', () => {
        const engine = new StatsEngine();
        const mod = new WpnShootModule({ statsEngine: engine });
        expect(mod.statsEngine).toBe(engine);
    });

    it('accepts custom shot allocation', () => {
        const alloc = { power: 0.5, rate: 0.2, range: 0.2, accuracy: 0.1 };
        const mod = new WpnShootModule({ shotAllocation: alloc });
        expect(mod.shotAllocation).toBe(alloc);
    });
});

describe('WpnShootModule.tick - no action cases', () => {
    let mod;
    let engine;

    beforeEach(() => {
        engine = new StatsEngine();
        mod = new WpnShootModule({ statsEngine: engine });
    });

    it('returns no action when unit has no WPN_SHOOT stat', () => {
        const attacker = makeUnit({ effectiveStats: { MOVE_ROLL: 100 } });
        const enemy = makeEnemy();
        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.fired).toBe(false);
        expect(result.damage).toBe(0);
        expect(result.targetId).toBeNull();
    });

    it('returns no action when WPN_SHOOT is 0', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 0 } });
        const enemy = makeEnemy();
        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.fired).toBe(false);
    });

    it('returns no action when no hostile units exist', () => {
        const attacker = makeUnit();
        const friendly = makeUnit({ id: 'friend-1', playerId: 'player-1', position: { x: 3, y: 0, z: 0 } });
        const result = mod.tick(attacker, [attacker, friendly], null, 0.05);

        expect(result.fired).toBe(false);
        expect(result.targetId).toBeNull();
    });

    it('returns no action when enemies are out of range', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        // Far away enemy - default range is very small with 25% allocation
        const enemy = makeEnemy({ position: { x: 9999, y: 0, z: 0 } });
        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.fired).toBe(false);
    });

    it('returns no action when enemies are disabled', () => {
        const attacker = makeUnit();
        const enemy = makeEnemy({ disabled: true });
        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.fired).toBe(false);
        expect(result.targetId).toBeNull();
    });

    it('returns no action when enemies have 0 health', () => {
        const attacker = makeUnit();
        const enemy = makeEnemy({ health: 0 });
        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.fired).toBe(false);
        expect(result.targetId).toBeNull();
    });
});

describe('WpnShootModule.tick - firing behavior', () => {
    let mod;
    let engine;

    beforeEach(() => {
        engine = new StatsEngine();
        // Use high power allocation so damage is significant, high range so enemies are in range
        mod = new WpnShootModule({
            statsEngine: engine,
            shotAllocation: { power: 0.5, rate: 0.1, range: 0.3, accuracy: 0.1 }
        });
    });

    it('fires on first tick when cooldown is 0', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 100 });

        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.fired).toBe(true);
        expect(result.targetId).toBe('enemy-1');
        expect(result.damage).toBeGreaterThan(0);
    });

    it('does not fire while on cooldown', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 1000 });

        // First tick fires
        const result1 = mod.tick(attacker, [attacker, enemy], null, 0.05);
        expect(result1.fired).toBe(true);

        // Second tick should be on cooldown
        const result2 = mod.tick(attacker, [attacker, enemy], null, 0.05);
        expect(result2.fired).toBe(false);
        expect(result2.targetId).toBe('enemy-1'); // Still tracks target
    });

    it('fires again after cooldown expires', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 1000 });

        // Fire
        mod.tick(attacker, [attacker, enemy], null, 0.05);

        // Get the cooldown
        const cooldown = mod.getCooldown(attacker.id);
        expect(cooldown).toBeGreaterThan(0);

        // Advance time past cooldown
        const result = mod.tick(attacker, [attacker, enemy], null, cooldown + 0.01);
        expect(result.fired).toBe(true);
    });

    it('sets cooldown after firing equal to interval', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 1000 });

        mod.tick(attacker, [attacker, enemy], null, 0.05);

        const cooldown = mod.getCooldown(attacker.id);
        // Cooldown should be > 0 (the fire interval)
        expect(cooldown).toBeGreaterThan(0);
    });

    it('reduces enemy health when hitting', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 100 });

        const healthBefore = enemy.health;
        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.hit).toBe(true);
        expect(enemy.health).toBeLessThan(healthBefore);
    });
});

describe('WpnShootModule.tick - kill and wreck transition', () => {
    let mod;
    let engine;

    beforeEach(() => {
        engine = new StatsEngine();
        mod = new WpnShootModule({
            statsEngine: engine,
            shotAllocation: { power: 0.5, rate: 0.1, range: 0.3, accuracy: 0.1 }
        });
    });

    it('kills enemy with low health and transitions to wreck', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 1 });

        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.killed).toBe(true);
        expect(enemy.disabled).toBe(true);
        expect(enemy.health).toBe(0);
    });

    it('does not kill enemy with sufficient health', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 10000 });

        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.killed).toBe(false);
        expect(enemy.disabled).toBe(false);
        expect(enemy.health).toBeGreaterThan(0);
    });

    it('wreck stops being targeted in subsequent ticks', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 1 });

        // Kill the enemy
        mod.tick(attacker, [attacker, enemy], null, 0.05);
        expect(enemy.disabled).toBe(true);

        // Wait for cooldown to expire
        const cooldown = mod.getCooldown(attacker.id);

        // Next tick should find no valid target (enemy is wreck)
        const result = mod.tick(attacker, [attacker, enemy], null, cooldown + 0.01);
        expect(result.fired).toBe(false);
        expect(result.targetId).toBeNull();
    });
});

describe('WpnShootModule.tick - target selection', () => {
    let mod;
    let engine;

    beforeEach(() => {
        engine = new StatsEngine();
        mod = new WpnShootModule({
            statsEngine: engine,
            shotAllocation: { power: 0.25, rate: 0.1, range: 0.55, accuracy: 0.1 }
        });
    });

    it('targets closest enemy', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const farEnemy = makeEnemy({ id: 'enemy-far', position: { x: 4, y: 0, z: 0 }, health: 100 });
        const closeEnemy = makeEnemy({ id: 'enemy-close', position: { x: 1, y: 0, z: 0 }, health: 100 });

        const result = mod.tick(attacker, [attacker, farEnemy, closeEnemy], null, 0.05);

        expect(result.targetId).toBe('enemy-close');
    });

    it('uses deterministic tiebreaker (lower ID wins)', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        // Same distance, different IDs
        const enemyB = makeEnemy({ id: 'enemy-b', position: { x: 2, y: 0, z: 0 }, health: 100 });
        const enemyA = makeEnemy({ id: 'enemy-a', position: { x: 2, y: 0, z: 0 }, health: 100 });

        const result = mod.tick(attacker, [attacker, enemyB, enemyA], null, 0.05);

        expect(result.targetId).toBe('enemy-a');
    });

    it('skips friendly units', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const friendly = makeUnit({
            id: 'friendly-1',
            playerId: 'player-1',
            position: { x: 1, y: 0, z: 0 },
            health: 100
        });
        const enemy = makeEnemy({ position: { x: 2, y: 0, z: 0 }, health: 100 });

        const result = mod.tick(attacker, [attacker, friendly, enemy], null, 0.05);

        expect(result.targetId).toBe('enemy-1');
    });
});

describe('WpnShootModule.tick - shield absorption', () => {
    let mod;

    beforeEach(() => {
        mod = new WpnShootModule({
            statsEngine: new StatsEngine(),
            shotAllocation: { power: 0.5, rate: 0.1, range: 0.3, accuracy: 0.1 }
        });
    });

    it('shields absorb damage before health', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({
            position: { x: 1, y: 0, z: 0 },
            health: 100,
            shieldLevel: 50
        });

        const result = mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(result.hit).toBe(true);
        // Shield should have been reduced
        expect(enemy.shieldLevel).toBeLessThan(50);
    });

    it('shield fully absorbs small damage', () => {
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({
            position: { x: 1, y: 0, z: 0 },
            health: 100,
            shieldLevel: 10000
        });

        mod.tick(attacker, [attacker, enemy], null, 0.05);

        // Health should be untouched
        expect(enemy.health).toBe(100);
        expect(enemy.shieldLevel).toBeLessThan(10000);
    });
});

describe('WpnShootModule.getCooldown', () => {
    it('returns 0 for unknown units', () => {
        const mod = new WpnShootModule();
        expect(mod.getCooldown('unknown-unit')).toBe(0);
    });

    it('returns remaining cooldown after firing', () => {
        const mod = new WpnShootModule({
            statsEngine: new StatsEngine(),
            shotAllocation: { power: 0.5, rate: 0.1, range: 0.3, accuracy: 0.1 }
        });
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 1000 });

        mod.tick(attacker, [attacker, enemy], null, 0.05);

        expect(mod.getCooldown(attacker.id)).toBeGreaterThan(0);
    });
});

describe('WpnShootModule.reset', () => {
    it('clears all fire timers', () => {
        const mod = new WpnShootModule({
            statsEngine: new StatsEngine(),
            shotAllocation: { power: 0.5, rate: 0.1, range: 0.3, accuracy: 0.1 }
        });
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 1000 });

        mod.tick(attacker, [attacker, enemy], null, 0.05);
        expect(mod.fireTimers.size).toBe(1);

        mod.reset();
        expect(mod.fireTimers.size).toBe(0);
    });
});

describe('WpnShootModule.removeUnit', () => {
    it('removes specific unit timer', () => {
        const mod = new WpnShootModule({
            statsEngine: new StatsEngine(),
            shotAllocation: { power: 0.5, rate: 0.1, range: 0.3, accuracy: 0.1 }
        });
        const attacker = makeUnit({ effectiveStats: { WPN_SHOOT: 100 } });
        const enemy = makeEnemy({ position: { x: 1, y: 0, z: 0 }, health: 1000 });

        mod.tick(attacker, [attacker, enemy], null, 0.05);
        expect(mod.getCooldown(attacker.id)).toBeGreaterThan(0);

        mod.removeUnit(attacker.id);
        expect(mod.getCooldown(attacker.id)).toBe(0);
    });

    it('does not throw for unknown unit', () => {
        const mod = new WpnShootModule();
        expect(() => mod.removeUnit('nonexistent')).not.toThrow();
    });
});

describe('WpnShootModule - multiple attackers', () => {
    it('tracks separate cooldowns per unit', () => {
        const mod = new WpnShootModule({
            statsEngine: new StatsEngine(),
            shotAllocation: { power: 0.25, rate: 0.1, range: 0.55, accuracy: 0.1 }
        });

        const attacker1 = makeUnit({ id: 'a1', effectiveStats: { WPN_SHOOT: 100 } });
        const attacker2 = makeUnit({ id: 'a2', effectiveStats: { WPN_SHOOT: 100 }, position: { x: 0, y: 0, z: 1 } });
        const enemy = makeEnemy({ position: { x: 2, y: 0, z: 0 }, health: 10000 });

        const allUnits = [attacker1, attacker2, enemy];

        // Both fire on first tick
        const r1 = mod.tick(attacker1, allUnits, null, 0.05);
        const r2 = mod.tick(attacker2, allUnits, null, 0.05);

        expect(r1.fired).toBe(true);
        expect(r2.fired).toBe(true);

        // Both on cooldown on second tick
        const r3 = mod.tick(attacker1, allUnits, null, 0.05);
        const r4 = mod.tick(attacker2, allUnits, null, 0.05);

        expect(r3.fired).toBe(false);
        expect(r4.fired).toBe(false);

        // Each has their own cooldown
        expect(mod.getCooldown('a1')).toBeGreaterThan(0);
        expect(mod.getCooldown('a2')).toBeGreaterThan(0);
    });
});
