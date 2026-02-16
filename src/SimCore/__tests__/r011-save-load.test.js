import { describe, it, expect } from 'vitest';

// Self-contained test — uses inline implementations (no Three.js deps)

class SeededRNG {
    constructor(seed = 0) {
        this._seed = seed >>> 0;
        this._state = this._seed;
        this._callCount = 0;
    }
    next() {
        this._callCount++;
        this._state = (this._state + 0x6D2B79F5) >>> 0;
        let t = this._state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    getState() { return { seed: this._seed, state: this._state, callCount: this._callCount }; }
    setState(state) {
        this._seed = state.seed >>> 0;
        this._state = state.state >>> 0;
        this._callCount = state.callCount;
    }
}

class TestSimLoop {
    constructor() { this.tickCount = 0; this.accumulatorMs = 0; this.lastFrameMs = 0; }
    getState() { return { tickCount: this.tickCount, accumulatorMs: this.accumulatorMs }; }
    setState(state) { this.tickCount = state.tickCount; this.accumulatorMs = state.accumulatorMs ?? 0; this.lastFrameMs = 0; }
    reset() { this.tickCount = 0; this.accumulatorMs = 0; this.lastFrameMs = 0; }
}

class TestIdGenerator {
    constructor() { this._entityIdCounter = 1; }
    nextEntityId() { return this._entityIdCounter++; }
    peekEntityId() { return this._entityIdCounter; }
    setEntityIdCounter(value) { this._entityIdCounter = value; }
}

class TestUnit {
    constructor(id, x, y, z) {
        this.id = id;
        this.position = { x, y, z };
        this.velocity = { x: 0, y: 0, z: 0 };
        this.health = 100;
        this.quaternion = { x: 0, y: 0, z: 0, w: 1 };
        this.headingQuaternion = { x: 0, y: 0, z: 0, w: 1 };
    }
    update(rng) {
        const dx = (rng.next() - 0.5) * 0.1;
        const dz = (rng.next() - 0.5) * 0.1;
        this.position.x += dx;
        this.position.z += dz;
        const angle = rng.next() * 0.1;
        const sinHalf = Math.sin(angle / 2);
        const cosHalf = Math.cos(angle / 2);
        this.headingQuaternion.y = sinHalf;
        this.headingQuaternion.w = cosHalf;
        this.quaternion.x = this.headingQuaternion.x;
        this.quaternion.y = this.headingQuaternion.y;
        this.quaternion.z = this.headingQuaternion.z;
        this.quaternion.w = this.headingQuaternion.w;
    }
}

const SAVE_SCHEMA_VERSION = 1;

function createSaveEnvelope(gameState, simState, rngState, entityIdCounter) {
    return {
        schemaVersion: SAVE_SCHEMA_VERSION,
        format: 'asterobia-save',
        savedAt: new Date().toISOString(),
        state: { game: gameState, simLoop: simState, rng: rngState, entityIdCounter }
    };
}

function validateSaveEnvelope(envelope) {
    if (!envelope || envelope.format !== 'asterobia-save') return { valid: false, error: 'Invalid format' };
    if (!envelope.state || !envelope.state.game || !envelope.state.simLoop || !envelope.state.rng) return { valid: false, error: 'Missing state' };
    return { valid: true };
}

class MemoryStorageAdapter {
    constructor() { this.store = new Map(); }
    save(key, data) { this.store.set(key, JSON.parse(JSON.stringify(data))); return { success: true }; }
    load(key) {
        if (!this.store.has(key)) return { success: false, error: 'Not found' };
        return { success: true, data: JSON.parse(JSON.stringify(this.store.get(key))) };
    }
}

function serializeGameState(game) {
    return {
        units: game.units.map(u => ({ id: u.id, position: { ...u.position }, velocity: { ...u.velocity }, health: u.health, quaternion: { ...u.quaternion } })),
        selectedUnitId: game.selectedUnit?.id ?? null
    };
}

function hashState(game) {
    let hash = `tick:${game.simLoop.tickCount}`;
    for (const unit of game.units) {
        hash += `|${unit.id}:${unit.position.x.toFixed(8)},${unit.position.y.toFixed(8)},${unit.position.z.toFixed(8)}`;
    }
    hash += `|rng:${game.rng.getState().callCount}`;
    return hash;
}

class TestSaveManager {
    constructor(game, storage) { this.game = game; this.storage = storage; }
    save(slotKey) {
        const gameState = serializeGameState(this.game);
        const simLoopState = this.game.simLoop.getState();
        const rngState = this.game.rng.getState();
        const entityIdCounter = this.game.idGenerator.peekEntityId();
        const envelope = createSaveEnvelope(gameState, simLoopState, rngState, entityIdCounter);
        return this.storage.save(slotKey, envelope);
    }
    load(slotKey) {
        const loadResult = this.storage.load(slotKey);
        if (!loadResult.success) return loadResult;
        const validation = validateSaveEnvelope(loadResult.data);
        if (!validation.valid) return { success: false, error: validation.error };
        const state = loadResult.data.state;
        this.game.simLoop.setState(state.simLoop);
        this.game.rng.setState(state.rng);
        this.game.idGenerator.setEntityIdCounter(state.entityIdCounter);
        this.game.units.length = 0;
        for (const unitData of state.game.units) {
            const unit = new TestUnit(unitData.id, unitData.position.x, unitData.position.y, unitData.position.z);
            unit.velocity = { ...unitData.velocity };
            unit.health = unitData.health;
            if (unitData.quaternion) {
                unit.quaternion = { ...unitData.quaternion };
                unit.headingQuaternion = { ...unitData.quaternion };
            }
            this.game.units.push(unit);
        }
        if (state.game.selectedUnitId != null) {
            const selected = this.game.units.find(u => u.id === state.game.selectedUnitId);
            if (selected) this.game.selectedUnit = selected;
        }
        return { success: true };
    }
}

class TestGame {
    constructor(seed = 12345) {
        this.rng = new SeededRNG(seed);
        this.simLoop = new TestSimLoop();
        this.idGenerator = new TestIdGenerator();
        this.units = [];
        this.selectedUnit = null;
    }
    createUnit(x, y, z) {
        const id = this.idGenerator.nextEntityId();
        const unit = new TestUnit(id, x, y, z);
        this.units.push(unit);
        return unit;
    }
    tick() {
        this.simLoop.tickCount++;
        for (const unit of this.units) unit.update(this.rng);
    }
}

describe('R011 Save/Load', () => {
    it('save creates valid envelope with all state', () => {
        const game = new TestGame(12345);
        const storage = new MemoryStorageAdapter();
        const saveManager = new TestSaveManager(game, storage);

        game.createUnit(0, 0, 0);
        game.createUnit(10, 0, 10);
        for (let i = 0; i < 10; i++) game.tick();

        const result = saveManager.save('test1');
        expect(result.success).toBe(true);

        const loadResult = storage.load('test1');
        const envelope = loadResult.data;
        expect(envelope.format).toBe('asterobia-save');
        expect(envelope.schemaVersion).toBe(1);
        expect(envelope.state.simLoop.tickCount).toBe(10);
        expect(envelope.state.game.units.length).toBe(2);
        expect(envelope.state.rng.callCount).toBeGreaterThan(0);
        expect(envelope.state.entityIdCounter).toBe(3);
    });

    it('load restores state exactly', () => {
        const game = new TestGame(12345);
        const storage = new MemoryStorageAdapter();
        const saveManager = new TestSaveManager(game, storage);

        game.createUnit(5, 0, 5);
        for (let i = 0; i < 20; i++) game.tick();

        const hashBeforeSave = hashState(game);
        saveManager.save('test2');

        for (let i = 0; i < 50; i++) game.tick();

        const result = saveManager.load('test2');
        expect(result.success).toBe(true);

        expect(hashState(game)).toBe(hashBeforeSave);
        expect(game.simLoop.tickCount).toBe(20);
    });

    it('loaded game continues identically to original', () => {
        const gameA = new TestGame(12345);
        gameA.createUnit(0, 0, 0);
        gameA.createUnit(5, 0, 5);

        for (let i = 0; i < 30; i++) gameA.tick();

        const storage = new MemoryStorageAdapter();
        new TestSaveManager(gameA, storage).save('checkpoint');

        const hashesA = [];
        for (let i = 30; i < 100; i++) {
            gameA.tick();
            hashesA.push(hashState(gameA));
        }

        const gameB = new TestGame(99999);
        gameB.createUnit(999, 999, 999);
        for (let i = 0; i < 5; i++) gameB.tick();

        const loadResult = new TestSaveManager(gameB, storage).load('checkpoint');
        expect(loadResult.success).toBe(true);
        expect(gameB.simLoop.tickCount).toBe(30);

        const hashesB = [];
        for (let i = 30; i < 100; i++) {
            gameB.tick();
            hashesB.push(hashState(gameB));
        }

        for (let i = 0; i < hashesA.length; i++) {
            expect(hashesA[i]).toBe(hashesB[i]);
        }
    });

    it('multiple save/load cycles maintain determinism', () => {
        const storage = new MemoryStorageAdapter();
        const hashes = [];

        const game1 = new TestGame(54321);
        game1.createUnit(1, 0, 1);
        game1.createUnit(2, 0, 2);
        game1.createUnit(3, 0, 3);

        for (let i = 0; i < 50; i++) game1.tick();
        new TestSaveManager(game1, storage).save('slot');

        for (let i = 50; i < 100; i++) {
            game1.tick();
            hashes.push(hashState(game1));
        }

        const game2 = new TestGame(0);
        new TestSaveManager(game2, storage).load('slot');

        for (let i = 50; i < 100; i++) {
            game2.tick();
            expect(hashState(game2)).toBe(hashes[i - 50]);
        }
    });

    it('RNG state is correctly preserved', () => {
        const game = new TestGame(11111);
        const storage = new MemoryStorageAdapter();
        const saveManager = new TestSaveManager(game, storage);

        game.createUnit(0, 0, 0);
        for (let i = 0; i < 25; i++) game.tick();

        const rngStateBefore = game.rng.getState();
        saveManager.save('rng_test');

        for (let i = 0; i < 100; i++) game.rng.next();

        saveManager.load('rng_test');

        const rngStateAfter = game.rng.getState();
        expect(rngStateAfter.seed).toBe(rngStateBefore.seed);
        expect(rngStateAfter.state).toBe(rngStateBefore.state);
        expect(rngStateAfter.callCount).toBe(rngStateBefore.callCount);
    });

    it('entity ID counter is preserved', () => {
        const game = new TestGame(22222);
        const storage = new MemoryStorageAdapter();
        const saveManager = new TestSaveManager(game, storage);

        for (let i = 0; i < 5; i++) game.createUnit(i, 0, i);

        expect(game.idGenerator.peekEntityId()).toBe(6);
        saveManager.save('id_test');

        for (let i = 0; i < 10; i++) game.createUnit(i, 0, i);
        expect(game.idGenerator.peekEntityId()).toBe(16);

        saveManager.load('id_test');
        expect(game.idGenerator.peekEntityId()).toBe(6);

        const newUnit = game.createUnit(0, 0, 0);
        expect(newUnit.id).toBe(6);
    });

    it('save/load with zero units works', () => {
        const game = new TestGame(33333);
        const storage = new MemoryStorageAdapter();
        const saveManager = new TestSaveManager(game, storage);

        for (let i = 0; i < 10; i++) game.tick();
        saveManager.save('empty');

        game.createUnit(0, 0, 0);
        game.createUnit(1, 0, 1);

        saveManager.load('empty');
        expect(game.units.length).toBe(0);
        expect(game.simLoop.tickCount).toBe(10);
    });

    it('invalid save data is rejected', () => {
        const game = new TestGame(44444);
        const storage = new MemoryStorageAdapter();
        const saveManager = new TestSaveManager(game, storage);

        storage.save('bad1', { garbage: true });
        storage.save('bad2', { format: 'wrong-format', state: {} });
        storage.save('bad3', { format: 'asterobia-save' });

        expect(saveManager.load('bad1').success).toBe(false);
        expect(saveManager.load('bad2').success).toBe(false);
        expect(saveManager.load('bad3').success).toBe(false);
    });

    it('load nonexistent save fails gracefully', () => {
        const game = new TestGame(55555);
        const storage = new MemoryStorageAdapter();
        const saveManager = new TestSaveManager(game, storage);

        const result = saveManager.load('does_not_exist');
        expect(result.success).toBe(false);
        expect(typeof result.error).toBe('string');
    });

    it('quaternion/heading is restored after save/load', () => {
        const game = new TestGame(77777);
        const storage = new MemoryStorageAdapter();
        const saveManager = new TestSaveManager(game, storage);

        game.createUnit(0, 0, 0);
        for (let i = 0; i < 20; i++) game.tick();

        const quatBeforeSave = { ...game.units[0].quaternion };

        const isIdentity = (
            Math.abs(quatBeforeSave.x) < 0.001 &&
            Math.abs(quatBeforeSave.y) < 0.001 &&
            Math.abs(quatBeforeSave.z) < 0.001 &&
            Math.abs(quatBeforeSave.w - 1) < 0.001
        );
        expect(isIdentity).toBe(false);

        saveManager.save('rotation_test');

        game.units[0].quaternion = { x: 0, y: 0, z: 0, w: 1 };
        game.units[0].headingQuaternion = { x: 0, y: 0, z: 0, w: 1 };

        const result = saveManager.load('rotation_test');
        expect(result.success).toBe(true);

        const restoredUnit = game.units[0];
        expect(Math.abs(restoredUnit.quaternion.x - quatBeforeSave.x)).toBeLessThan(0.0001);
        expect(Math.abs(restoredUnit.quaternion.y - quatBeforeSave.y)).toBeLessThan(0.0001);
        expect(Math.abs(restoredUnit.quaternion.w - quatBeforeSave.w)).toBeLessThan(0.0001);
        expect(Math.abs(restoredUnit.headingQuaternion.y - quatBeforeSave.y)).toBeLessThan(0.0001);
    });
});
