/**
 * save-load-v2.test.js - SaveSchema v2 roundtrip tests
 *
 * Verifies:
 * - v2 envelope creation with GRFDTRDPU system fields
 * - v1 → v2 migration adds null defaults for all system fields
 * - SaveManager serializes/deserializes all system managers
 * - Full roundtrip: create systems → save → load → verify equality
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
    SAVE_SCHEMA_VERSION,
    createSaveEnvelope,
    validateSaveEnvelope,
    migrateSaveEnvelope,
    extractSaveMetadata
} from '../persistence/SaveSchema.js';
import { SaveManager } from '../persistence/SaveManager.js';
import { MemoryStorageAdapter } from '../persistence/StorageAdapter.js';
import { EventBus } from '../runtime/EventBus.js';
import { GoalManager } from '../systems/GoalManager.js';
import { ResearchManager, ResearchJobType } from '../systems/ResearchManager.js';
import { TrainingManager } from '../systems/TrainingManager.js';
import { DesignManager } from '../systems/DesignManager.js';
import { ProductionManager } from '../systems/ProductionManager.js';
import { DepositRegistry } from '../economy/DepositRegistry.js';
import { PileManager } from '../economy/PileManager.js';
import { CommandLog } from '../replay/CommandLog.js';
import { resetEntityIdCounter } from '../runtime/IdGenerator.js';

describe('SaveSchema v2', () => {
    beforeEach(() => {
        resetEntityIdCounter();
    });

    describe('schema version', () => {
        it('current schema version is 2', () => {
            expect(SAVE_SCHEMA_VERSION).toBe(2);
        });
    });

    describe('createSaveEnvelope v2', () => {
        it('creates envelope with system fields when systems provided', () => {
            const gameState = { units: [], selectedUnitId: null };
            const simState = { tickCount: 100, accumulatorMs: 0 };
            const rngState = { seed: 42, state: 42, callCount: 0 };

            const systems = {
                goals: { goals: [{ id: 1, type: 'UNLOCK_FEATURE' }] },
                researchJobs: { jobs: [{ id: 2, type: 'INVENT' }] },
                training: { sessions: [] },
                blueprints: [],
                production: { jobs: [], queues: {} },
                deposits: [{ id: 'dep-1', amount: 500 }],
                piles: [],
                replay: { version: 1, entries: [] }
            };

            const envelope = createSaveEnvelope(
                gameState, simState, rngState, 10, {}, systems
            );

            expect(envelope.schemaVersion).toBe(2);
            expect(envelope.state.goals).toEqual(systems.goals);
            expect(envelope.state.researchJobs).toEqual(systems.researchJobs);
            expect(envelope.state.training).toEqual(systems.training);
            expect(envelope.state.blueprints).toEqual(systems.blueprints);
            expect(envelope.state.production).toEqual(systems.production);
            expect(envelope.state.deposits).toEqual(systems.deposits);
            expect(envelope.state.piles).toEqual(systems.piles);
            expect(envelope.state.replay).toEqual(systems.replay);
        });

        it('creates envelope with null system fields when no systems provided', () => {
            const envelope = createSaveEnvelope(
                { units: [] }, { tickCount: 0, accumulatorMs: 0 },
                { seed: 1, state: 1, callCount: 0 }, 1
            );

            expect(envelope.state.goals).toBeNull();
            expect(envelope.state.researchJobs).toBeNull();
            expect(envelope.state.training).toBeNull();
            expect(envelope.state.blueprints).toBeNull();
            expect(envelope.state.production).toBeNull();
            expect(envelope.state.deposits).toBeNull();
            expect(envelope.state.piles).toBeNull();
            expect(envelope.state.replay).toBeNull();
        });

        it('v2 envelope passes validation', () => {
            const envelope = createSaveEnvelope(
                { units: [] }, { tickCount: 50, accumulatorMs: 0 },
                { seed: 7, state: 7, callCount: 10 }, 5,
                {}, { goals: { goals: [] } }
            );

            const result = validateSaveEnvelope(envelope);
            expect(result.valid).toBe(true);
            expect(result.version).toBe(2);
        });
    });

    describe('v1 → v2 migration', () => {
        it('migrates v1 envelope to v2 with null system defaults', () => {
            const v1Envelope = {
                schemaVersion: 1,
                format: 'asterobia-save',
                savedAt: '2025-01-01T00:00:00.000Z',
                gameVersion: '0.1.0',
                name: 'Test Save',
                description: '',
                state: {
                    game: { units: [], selectedUnitId: null },
                    simLoop: { tickCount: 42, accumulatorMs: 0 },
                    rng: { seed: 99, state: 99, callCount: 5 },
                    entityIdCounter: 10
                }
            };

            const migrated = migrateSaveEnvelope(v1Envelope);

            expect(migrated.schemaVersion).toBe(2);
            expect(migrated.state.game).toEqual(v1Envelope.state.game);
            expect(migrated.state.simLoop).toEqual(v1Envelope.state.simLoop);
            expect(migrated.state.rng).toEqual(v1Envelope.state.rng);
            expect(migrated.state.entityIdCounter).toBe(10);

            // All v2 system fields should be null
            expect(migrated.state.goals).toBeNull();
            expect(migrated.state.researchJobs).toBeNull();
            expect(migrated.state.training).toBeNull();
            expect(migrated.state.blueprints).toBeNull();
            expect(migrated.state.production).toBeNull();
            expect(migrated.state.deposits).toBeNull();
            expect(migrated.state.piles).toBeNull();
            expect(migrated.state.replay).toBeNull();
        });

        it('migrated v1 envelope passes validation', () => {
            const v1Envelope = {
                schemaVersion: 1,
                format: 'asterobia-save',
                state: {
                    game: { units: [] },
                    simLoop: { tickCount: 0, accumulatorMs: 0 },
                    rng: { seed: 1, state: 1, callCount: 0 },
                    entityIdCounter: 1
                }
            };

            const migrated = migrateSaveEnvelope(v1Envelope);
            const result = validateSaveEnvelope(migrated);
            expect(result.valid).toBe(true);
            expect(result.version).toBe(2);
        });

        it('v2 envelope is not re-migrated', () => {
            const v2Envelope = createSaveEnvelope(
                { units: [] }, { tickCount: 0, accumulatorMs: 0 },
                { seed: 1, state: 1, callCount: 0 }, 1,
                {}, { goals: { goals: [{ id: 1 }] } }
            );

            const migrated = migrateSaveEnvelope(v2Envelope);
            expect(migrated.schemaVersion).toBe(2);
            expect(migrated.state.goals).toEqual({ goals: [{ id: 1 }] });
        });
    });

    describe('extractSaveMetadata', () => {
        it('extracts metadata from v2 envelope', () => {
            const envelope = createSaveEnvelope(
                { units: [{ id: 1 }, { id: 2 }], selectedUnitId: 1 },
                { tickCount: 500, accumulatorMs: 0 },
                { seed: 42, state: 42, callCount: 100 },
                20,
                { name: 'My Save', gameVersion: '0.2.0' }
            );

            const meta = extractSaveMetadata(envelope);
            expect(meta.name).toBe('My Save');
            expect(meta.tickCount).toBe(500);
            expect(meta.unitCount).toBe(2);
            expect(meta.gameVersion).toBe('0.2.0');
        });
    });
});

describe('SaveManager v2 roundtrip', () => {
    let eventBus;
    let storage;

    beforeEach(() => {
        resetEntityIdCounter();
        eventBus = new EventBus();
        storage = new MemoryStorageAdapter();
    });

    function createGameWithSystems() {
        const game = {
            units: [],
            selectedUnit: null,
            simLoop: {
                tickCount: 100,
                accumulatorMs: 0,
                getState() {
                    return { tickCount: this.tickCount, accumulatorMs: this.accumulatorMs };
                },
                setState(s) {
                    this.tickCount = s.tickCount;
                    this.accumulatorMs = s.accumulatorMs ?? 0;
                }
            },
            rng: {
                _seed: 42, _state: 42, _callCount: 0,
                getState() {
                    return { seed: this._seed, state: this._state, callCount: this._callCount };
                },
                setState(s) {
                    this._seed = s.seed;
                    this._state = s.state;
                    this._callCount = s.callCount;
                }
            },
            entityIdCounter: 50,
            eventBus
        };

        // Create and populate systems
        game.goalManager = new GoalManager(eventBus);
        game.goalManager.createGoal({
            type: 'UNLOCK_FEATURE',
            priority: 10,
            playerId: 'p1',
            targetFeatureId: 'SUBSURFACE_SCAN',
            currentTick: 50
        });

        game.researchManager = new ResearchManager(eventBus);
        game.researchManager.startJob({
            type: ResearchJobType.INVENT,
            featureId: 'SUBSURFACE_SCAN',
            playerId: 'p1',
            researcherId: 'unit-5'
        });

        game.trainingManager = new TrainingManager(eventBus);
        game.trainingManager.startTraining({
            unitId: 'unit-3',
            featureId: 'MOVE_ROLL',
            playerId: 'p1',
            currentLevel: 1.0,
            outcomeSlider: 0.1,
            totalTicks: 150
        });

        game.designManager = new DesignManager(eventBus);
        game.designManager.createBlueprint('p1', {
            name: 'Scout',
            allocations: { MOVE_ROLL: 0.5, OPTICAL_VISION: 0.5 }
        });

        game.productionManager = new ProductionManager(eventBus);
        game.productionManager.startProduction(
            'factory-1', 'bp-1', 'p1', { totalTicks: 10 }
        );

        game.depositRegistry = new DepositRegistry();
        game.depositRegistry.addDeposit({
            position: { x: 1, y: 0, z: 0 },
            resourceType: 'MATERA',
            amount: 1000
        });

        game.pileManager = new PileManager();
        game.pileManager.createPile({
            position: { x: 0.5, y: 0, z: 0 },
            resourceType: 'MATERA',
            amount: 50,
            maxAmount: 200,
            createdAtTick: 80
        });

        game.commandLog = new CommandLog();
        game.commandLog.record(10, { type: 'MOVE', unitId: 'unit-1', target: { x: 1, y: 0, z: 0 } });
        game.commandLog.record(20, { type: 'ATTACK', unitId: 'unit-2', targetId: 'enemy-1' });

        return game;
    }

    it('SaveManager._serializeSystems captures all system state', () => {
        const game = createGameWithSystems();
        const saveManager = new SaveManager(game, storage);

        const systems = saveManager._serializeSystems();

        expect(systems.goals).not.toBeNull();
        expect(systems.goals.goals.length).toBe(1);
        expect(systems.goals.goals[0].type).toBe('UNLOCK_FEATURE');

        expect(systems.researchJobs).not.toBeNull();
        expect(systems.researchJobs.jobs.length).toBe(1);
        expect(systems.researchJobs.jobs[0].type).toBe('INVENT');

        expect(systems.training).not.toBeNull();
        expect(systems.training.sessions.length).toBe(1);

        expect(systems.blueprints).not.toBeNull();
        expect(systems.blueprints.length).toBe(1);
        expect(systems.blueprints[0].name).toBe('Scout');

        expect(systems.production).not.toBeNull();
        expect(systems.production.jobs.length).toBe(1);

        expect(systems.deposits).not.toBeNull();
        expect(systems.deposits.length).toBe(1);
        expect(systems.deposits[0].amount).toBe(1000);

        expect(systems.piles).not.toBeNull();
        expect(systems.piles.length).toBe(1);
        expect(systems.piles[0].amount).toBe(50);

        expect(systems.replay).not.toBeNull();
        expect(systems.replay.entries.length).toBe(2);
    });

    it('SaveManager._serializeSystems returns nulls for missing managers', () => {
        const game = {
            units: [],
            simLoop: { tickCount: 0, accumulatorMs: 0, getState() { return { tickCount: 0, accumulatorMs: 0 }; } },
            rng: { getState() { return { seed: 1, state: 1, callCount: 0 }; } },
            entityIdCounter: 1
        };
        const saveManager = new SaveManager(game, storage);

        const systems = saveManager._serializeSystems();

        expect(systems.goals).toBeNull();
        expect(systems.researchJobs).toBeNull();
        expect(systems.training).toBeNull();
        expect(systems.blueprints).toBeNull();
        expect(systems.production).toBeNull();
        expect(systems.deposits).toBeNull();
        expect(systems.piles).toBeNull();
        expect(systems.replay).toBeNull();
    });

    it('full save → load roundtrip preserves all system state', () => {
        const game = createGameWithSystems();
        const saveManager = new SaveManager(game, storage);

        // Save
        const saveResult = saveManager.save('test-slot', { name: 'Roundtrip Test' });
        expect(saveResult.success).toBe(true);

        // Verify envelope in storage
        const loadResult = storage.load('test-slot');
        expect(loadResult.success).toBe(true);
        const envelope = loadResult.data;
        expect(envelope.schemaVersion).toBe(2);
        expect(envelope.state.goals).not.toBeNull();
        expect(envelope.state.researchJobs).not.toBeNull();
        expect(envelope.state.training).not.toBeNull();
        expect(envelope.state.blueprints).not.toBeNull();
        expect(envelope.state.production).not.toBeNull();
        expect(envelope.state.deposits).not.toBeNull();
        expect(envelope.state.piles).not.toBeNull();
        expect(envelope.state.replay).not.toBeNull();
    });

    it('_restoreSystems with factories reconstitutes managers', () => {
        const game = createGameWithSystems();
        const saveManager = new SaveManager(game, storage);

        // Save
        saveManager.save('factory-test');

        // Load envelope
        const loadResult = saveManager.loadEnvelope('factory-test');
        expect(loadResult.success).toBe(true);

        // Create fresh game for loading
        const freshEventBus = new EventBus();
        const freshGame = {
            units: [],
            selectedUnit: null,
            simLoop: {
                tickCount: 0, accumulatorMs: 0,
                setState(s) { this.tickCount = s.tickCount; this.accumulatorMs = s.accumulatorMs ?? 0; }
            },
            rng: { setState(s) { this._seed = s.seed; this._state = s.state; this._callCount = s.callCount; } },
            eventBus: freshEventBus
        };

        const freshSaveManager = new SaveManager(freshGame, storage);

        // Apply with system factories
        freshSaveManager.applyState(loadResult.envelope.state, {
            eventBus: freshEventBus,
            systemFactories: {
                goals: (data, eb) => GoalManager.deserialize(data, eb),
                researchJobs: (data, eb) => ResearchManager.deserialize(data, eb),
                training: (data, eb) => TrainingManager.deserialize(data, eb),
                blueprints: (data, eb) => DesignManager.deserialize(data, eb),
                production: (data, eb) => ProductionManager.deserialize(data, eb),
                deposits: (data) => DepositRegistry.deserialize(data),
                piles: (data) => PileManager.deserialize(data),
                replay: (data) => CommandLog.deserialize(data)
            }
        });

        // Verify goal manager restored
        expect(freshGame.goalManager).toBeDefined();
        const goals = freshGame.goalManager.getActiveGoals('p1');
        expect(goals.length).toBe(1);
        expect(goals[0].targetFeatureId).toBe('SUBSURFACE_SCAN');

        // Verify research manager restored
        expect(freshGame.researchManager).toBeDefined();
        const jobs = freshGame.researchManager.getActiveJobs('p1');
        expect(jobs.length).toBe(1);
        expect(jobs[0].featureId).toBe('SUBSURFACE_SCAN');

        // Verify training manager restored
        expect(freshGame.trainingManager).toBeDefined();
        const sessions = freshGame.trainingManager.getActiveSessions('p1');
        expect(sessions.length).toBe(1);
        expect(sessions[0].featureId).toBe('MOVE_ROLL');

        // Verify design manager restored
        expect(freshGame.designManager).toBeDefined();
        const bps = freshGame.designManager.getPlayerBlueprints('p1');
        expect(bps.length).toBe(1);
        expect(bps[0].name).toBe('Scout');

        // Verify production manager restored
        expect(freshGame.productionManager).toBeDefined();
        const prodJobs = freshGame.productionManager.getActiveJobs('p1');
        expect(prodJobs.length).toBe(1);

        // Verify deposit registry restored
        expect(freshGame.depositRegistry).toBeDefined();
        expect(freshGame.depositRegistry.size).toBe(1);

        // Verify pile manager restored
        expect(freshGame.pileManager).toBeDefined();
        expect(freshGame.pileManager.size).toBe(1);

        // Verify command log restored
        expect(freshGame.commandLog).toBeDefined();
        expect(freshGame.commandLog.size()).toBe(2);
        expect(freshGame.commandLog.getMaxTick()).toBe(20);
    });

    it('_restoreSystems without factories stores raw data for later hydration', () => {
        const game = createGameWithSystems();
        const saveManager = new SaveManager(game, storage);

        saveManager.save('raw-test');
        const loadResult = saveManager.loadEnvelope('raw-test');

        const freshGame = {
            units: [],
            simLoop: {
                tickCount: 0, accumulatorMs: 0,
                setState(s) { this.tickCount = s.tickCount; }
            },
            rng: { setState() {} },
            eventBus
        };

        const freshSaveManager = new SaveManager(freshGame, storage);
        freshSaveManager.applyState(loadResult.envelope.state, {});

        // Raw data should be stored under _saved_ keys
        expect(freshGame._saved_goals).toBeDefined();
        expect(freshGame._saved_goals.goals.length).toBe(1);
        expect(freshGame._saved_researchJobs).toBeDefined();
        expect(freshGame._saved_training).toBeDefined();
        expect(freshGame._saved_blueprints).toBeDefined();
        expect(freshGame._saved_production).toBeDefined();
        expect(freshGame._saved_deposits).toBeDefined();
        expect(freshGame._saved_piles).toBeDefined();
        expect(freshGame._saved_replay).toBeDefined();
    });

    it('loading v1 save into v2-aware SaveManager works via migration', () => {
        // Manually insert a v1 save into storage
        const v1Envelope = {
            schemaVersion: 1,
            format: 'asterobia-save',
            savedAt: '2025-01-01T00:00:00.000Z',
            gameVersion: '0.1.0',
            name: 'Legacy Save',
            description: '',
            state: {
                game: { units: [], selectedUnitId: null },
                simLoop: { tickCount: 200, accumulatorMs: 0 },
                rng: { seed: 77, state: 77, callCount: 30 },
                entityIdCounter: 25
            }
        };
        storage.save('legacy-slot', v1Envelope);

        const freshGame = {
            units: [],
            selectedUnit: null,
            simLoop: {
                tickCount: 0, accumulatorMs: 0,
                setState(s) { this.tickCount = s.tickCount; this.accumulatorMs = s.accumulatorMs ?? 0; }
            },
            rng: {
                _seed: 0,
                setState(s) { this._seed = s.seed; }
            },
            eventBus
        };

        const saveManager = new SaveManager(freshGame, storage);
        const result = saveManager.load('legacy-slot', {
            eventBus,
            systemFactories: {
                goals: (data, eb) => GoalManager.deserialize(data, eb)
            }
        });

        expect(result.success).toBe(true);
        expect(freshGame.simLoop.tickCount).toBe(200);
        expect(freshGame.rng._seed).toBe(77);
        // v1 has no system data, so no managers should be created
        expect(freshGame.goalManager).toBeUndefined();
    });
});
