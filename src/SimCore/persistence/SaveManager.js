/**
 * SaveManager - Game State Save/Load Orchestrator
 *
 * R011: Coordinates serialization and persistence of full SimCore state.
 *
 * Responsibilities:
 * - Serialize all determinism-critical state (game, simLoop, RNG, entityId)
 * - Package into versioned save envelope
 * - Persist via StorageAdapter (localStorage by default)
 * - Restore/hydrate SimCore from saved state
 *
 * Usage:
 *   const saveManager = new SaveManager(game, storageAdapter);
 *   saveManager.save('slot1');
 *   saveManager.load('slot1');
 */

import { serializeState, serializeUnit } from '../runtime/StateSurface.js';
import { createSaveEnvelope, validateSaveEnvelope, migrateSaveEnvelope, extractSaveMetadata } from './SaveSchema.js';
import { defaultStorageAdapter } from './StorageAdapter.js';

/**
 * SaveManager orchestrates save/load operations.
 */
export class SaveManager {
    /**
     * @param {Object} game - Game instance with simLoop, rng, units, etc.
     * @param {Object} [storageAdapter] - Storage backend (default: localStorage)
     */
    constructor(game, storageAdapter = defaultStorageAdapter) {
        this.game = game;
        this.storage = storageAdapter;
    }

    /**
     * Save current game state to storage.
     *
     * @param {string} slotKey - Save slot identifier
     * @param {Object} [metadata] - Optional metadata (name, description)
     * @returns {{ success: boolean, error?: string }}
     */
    /**
     * Collect serialized state from all GRFDTRDPU systems on game instance.
     * Returns an object with system keys set to serialized data or null.
     *
     * @returns {Object} System states for v2 save envelope
     * @private
     */
    _serializeSystems() {
        const game = this.game;
        return {
            goals: game.goalManager?.serialize?.() ?? null,
            researchJobs: game.researchManager?.serialize?.() ?? null,
            training: game.trainingManager?.serialize?.() ?? null,
            blueprints: game.designManager?.serialize?.() ?? null,
            production: game.productionManager?.serialize?.() ?? null,
            deposits: game.depositRegistry?.serialize?.() ?? null,
            piles: game.pileManager?.serialize?.() ?? null,
            replay: game.commandLog?.serialize?.() ?? null
        };
    }

    save(slotKey, metadata = {}) {
        try {
            const game = this.game;

            // 1. Serialize game state (units, commands, etc.)
            const gameState = serializeState(game);

            // 2. Get SimLoop state
            const simLoopState = game.simLoop?.getState?.() ?? {
                tickCount: game.simLoop?.tickCount ?? 0,
                accumulatorMs: game.simLoop?.accumulatorMs ?? 0
            };

            // 3. Get RNG state
            const rngState = game.rng?.getState?.() ?? {
                seed: 0,
                state: 0,
                callCount: 0
            };

            // 4. Get entity ID counter
            const entityIdCounter = game.idGenerator?.peekEntityId?.() ??
                                   game.entityIdCounter ?? 1;

            // 5. Serialize GRFDTRDPU systems (v2)
            const systems = this._serializeSystems();

            // 6. Create save envelope with versioning
            const envelope = createSaveEnvelope(
                gameState,
                simLoopState,
                rngState,
                entityIdCounter,
                metadata,
                systems
            );

            // 7. Persist to storage
            const result = this.storage.save(slotKey, envelope);

            if (!result.success) {
                return { success: false, error: result.error };
            }

            return { success: true };

        } catch (err) {
            return {
                success: false,
                error: `Save failed: ${err.message}`
            };
        }
    }

    /**
     * Load and validate save data (does not apply to game).
     *
     * @param {string} slotKey - Save slot identifier
     * @returns {{ success: boolean, envelope?: Object, error?: string }}
     */
    loadEnvelope(slotKey) {
        // 1. Load from storage
        const loadResult = this.storage.load(slotKey);
        if (!loadResult.success) {
            return { success: false, error: loadResult.error };
        }

        // 2. Validate
        const validation = validateSaveEnvelope(loadResult.data);
        if (!validation.valid) {
            return { success: false, error: validation.error };
        }

        // 3. Migrate if needed
        const envelope = migrateSaveEnvelope(loadResult.data);

        return { success: true, envelope };
    }

    /**
     * Load and apply saved state to game.
     *
     * @param {string} slotKey - Save slot identifier
     * @param {Object} [options] - Load options
     * @param {Function} [options.createUnit] - Unit factory function
     * @returns {{ success: boolean, error?: string }}
     */
    load(slotKey, options = {}) {
        // 1. Load envelope
        const loadResult = this.loadEnvelope(slotKey);
        if (!loadResult.success) {
            return loadResult;
        }

        const envelope = loadResult.envelope;
        const state = envelope.state;

        try {
            // 2. Apply to game
            this.applyState(state, options);

            return { success: true };

        } catch (err) {
            return {
                success: false,
                error: `Load failed: ${err.message}`
            };
        }
    }

    /**
     * Apply loaded state to game instance.
     * Separated for testability.
     *
     * @param {Object} state - State object from save envelope
     * @param {Object} [options] - Apply options
     */
    applyState(state, options = {}) {
        const game = this.game;

        // 1. Restore SimLoop state
        if (game.simLoop) {
            if (game.simLoop.setState) {
                game.simLoop.setState(state.simLoop);
            } else {
                // Fallback for older SimLoop
                game.simLoop.tickCount = state.simLoop.tickCount;
                game.simLoop.accumulatorMs = state.simLoop.accumulatorMs ?? 0;
                game.simLoop.lastFrameMs = 0;
            }
        }

        // 2. Restore RNG state
        if (game.rng && game.rng.setState) {
            game.rng.setState(state.rng);
        }

        // 3. Restore entity ID counter
        if (game.idGenerator && game.idGenerator.setEntityIdCounter) {
            game.idGenerator.setEntityIdCounter(state.entityIdCounter);
        } else if (game.setEntityIdCounter) {
            game.setEntityIdCounter(state.entityIdCounter);
        }

        // 4. Restore units
        this._restoreUnits(state.game.units, options);

        // 5. Restore selected unit
        if (state.game.selectedUnitId !== null && state.game.selectedUnitId !== undefined) {
            const selected = game.units?.find(u => u.id === state.game.selectedUnitId);
            if (selected) {
                game.selectedUnit = selected;
            }
        }

        // 6. Restore GRFDTRDPU systems (v2)
        this._restoreSystems(state, options);
    }

    /**
     * Restore GRFDTRDPU system managers from saved state (v2+).
     *
     * Uses the `systemFactories` option to map state keys to deserializers.
     * Each factory receives (data, eventBus) and returns a manager instance.
     * The result is set on `game[key]`.
     *
     * If no factories are provided, the raw data is stored on game
     * under the corresponding keys for later hydration.
     *
     * @param {Object} state - State object from save envelope
     * @param {Object} options - Restore options
     * @param {Object} [options.eventBus] - EventBus for managers that need it
     * @param {Object} [options.systemFactories] - Map of key → (data, eventBus) => manager
     * @private
     */
    _restoreSystems(state, options = {}) {
        const game = this.game;
        const eventBus = options.eventBus ?? game.eventBus ?? game._eventBus;
        const factories = options.systemFactories || {};

        const SYSTEM_KEYS = [
            { stateKey: 'goals', gameKey: 'goalManager' },
            { stateKey: 'researchJobs', gameKey: 'researchManager' },
            { stateKey: 'training', gameKey: 'trainingManager' },
            { stateKey: 'blueprints', gameKey: 'designManager' },
            { stateKey: 'production', gameKey: 'productionManager' },
            { stateKey: 'deposits', gameKey: 'depositRegistry' },
            { stateKey: 'piles', gameKey: 'pileManager' },
            { stateKey: 'replay', gameKey: 'commandLog' }
        ];

        for (const { stateKey, gameKey } of SYSTEM_KEYS) {
            const data = state[stateKey];
            if (data == null) continue;

            if (factories[stateKey]) {
                game[gameKey] = factories[stateKey](data, eventBus);
            } else {
                // Store raw data for later hydration
                game[`_saved_${stateKey}`] = data;
            }
        }
    }

    /**
     * Restore units from saved state.
     *
     * @param {Array} unitDataArray - Array of serialized unit data
     * @param {Object} options - Options with optional createUnit factory
     * @private
     */
    _restoreUnits(unitDataArray, options) {
        const game = this.game;

        if (!unitDataArray) {
            unitDataArray = [];
        }

        // Preferred: If game has restoreUnits (plural), delegate full array handling
        // This allows game to update existing units in-place without clearing
        if (game.restoreUnits) {
            game.restoreUnits(unitDataArray);
            return;
        }

        // Legacy path: clear and rebuild
        if (game.units) {
            game.units.length = 0;
        } else {
            game.units = [];
        }

        if (unitDataArray.length === 0) {
            return;
        }

        // If game has a restoreUnit method, use it
        if (game.restoreUnit) {
            for (const unitData of unitDataArray) {
                game.restoreUnit(unitData);
            }
            return;
        }

        // If createUnit factory provided in options
        if (options.createUnit) {
            for (const unitData of unitDataArray) {
                const unit = options.createUnit(unitData);
                if (unit) {
                    game.units.push(unit);
                }
            }
            return;
        }

        // Fallback: Store raw data (game must hydrate later)
        for (const unitData of unitDataArray) {
            game.units.push(unitData);
        }
    }

    /**
     * Delete a save slot.
     *
     * @param {string} slotKey - Save slot identifier
     * @returns {{ success: boolean }}
     */
    deleteSave(slotKey) {
        return this.storage.delete(slotKey);
    }

    /**
     * List all save slots.
     *
     * @returns {string[]} Array of save slot keys
     */
    listSaves() {
        return this.storage.list();
    }

    /**
     * Check if a save slot exists.
     *
     * @param {string} slotKey - Save slot identifier
     * @returns {boolean}
     */
    hasSave(slotKey) {
        return this.storage.exists(slotKey);
    }

    /**
     * Get metadata for a save without loading full state.
     *
     * @param {string} slotKey - Save slot identifier
     * @returns {{ success: boolean, metadata?: Object, error?: string }}
     */
    getSaveMetadata(slotKey) {
        const loadResult = this.storage.load(slotKey);
        if (!loadResult.success) {
            return { success: false, error: loadResult.error };
        }

        const metadata = extractSaveMetadata(loadResult.data);
        return { success: true, metadata };
    }

    /**
     * Export save as JSON string (for file download).
     *
     * @param {string} slotKey - Save slot identifier
     * @returns {{ success: boolean, json?: string, error?: string }}
     */
    exportSave(slotKey) {
        const loadResult = this.storage.load(slotKey);
        if (!loadResult.success) {
            return { success: false, error: loadResult.error };
        }

        return {
            success: true,
            json: JSON.stringify(loadResult.data, null, 2)
        };
    }

    /**
     * Import save from JSON string (from file upload).
     *
     * @param {string} slotKey - Save slot to import into
     * @param {string} json - JSON string of save data
     * @returns {{ success: boolean, error?: string }}
     */
    importSave(slotKey, json) {
        try {
            const data = JSON.parse(json);

            const validation = validateSaveEnvelope(data);
            if (!validation.valid) {
                return { success: false, error: validation.error };
            }

            return this.storage.save(slotKey, data);

        } catch (err) {
            return {
                success: false,
                error: `Import failed: ${err.message}`
            };
        }
    }

    // ============ R012: Async Methods for Supabase ============

    /**
     * Save current game state to async storage (e.g., Supabase).
     *
     * @param {string} slotKey - Save slot identifier
     * @param {Object} [metadata] - Optional metadata
     * @returns {Promise<{ success: boolean, data?: Object, error?: string }>}
     */
    async saveAsync(slotKey, metadata = {}) {
        try {
            const game = this.game;

            // 1. Serialize game state
            const gameState = serializeState(game);

            // 2. Get SimLoop state
            const simLoopState = game.simLoop?.getState?.() ?? {
                tickCount: game.simLoop?.tickCount ?? 0,
                accumulatorMs: game.simLoop?.accumulatorMs ?? 0
            };

            // 3. Get RNG state
            const rngState = game.rng?.getState?.() ?? {
                seed: 0,
                state: 0,
                callCount: 0
            };

            // 4. Get entity ID counter
            const entityIdCounter = game.idGenerator?.peekEntityId?.() ??
                                   game.entityIdCounter ?? 1;

            // 5. Serialize GRFDTRDPU systems (v2)
            const systems = this._serializeSystems();

            // 6. Create save envelope
            const envelope = createSaveEnvelope(
                gameState,
                simLoopState,
                rngState,
                entityIdCounter,
                metadata,
                systems
            );

            // 7. Persist to async storage
            const result = await this.storage.save(slotKey, envelope);

            if (!result.success) {
                return { success: false, error: result.error };
            }

            return { success: true, data: envelope };

        } catch (err) {
            return {
                success: false,
                error: `Async save failed: ${err.message}`
            };
        }
    }

    /**
     * Load and apply saved state from async storage.
     *
     * @param {string} slotKey - Save slot identifier
     * @param {Object} [options] - Load options
     * @returns {Promise<{ success: boolean, data?: Object, error?: string }>}
     */
    async loadAsync(slotKey, options = {}) {
        try {
            // 1. Load from async storage
            const loadResult = await this.storage.load(slotKey);
            if (!loadResult.success) {
                return loadResult;
            }

            // 2. Validate
            const validation = validateSaveEnvelope(loadResult.data);
            if (!validation.valid) {
                return { success: false, error: validation.error };
            }

            // 3. Migrate if needed
            const envelope = migrateSaveEnvelope(loadResult.data);
            const state = envelope.state;

            // 4. Apply to game
            this.applyState(state, options);

            return { success: true, data: envelope };

        } catch (err) {
            return {
                success: false,
                error: `Async load failed: ${err.message}`
            };
        }
    }
}
