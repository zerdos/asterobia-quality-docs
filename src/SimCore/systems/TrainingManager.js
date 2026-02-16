/**
 * TrainingManager - Unit/Feature Training Progression
 *
 * Manages training sessions that improve unit feature performance.
 * Part of the GRFDTRDPU pipeline (the T = Training step).
 *
 * Outcome is determined by an outcomeSlider (0-1):
 * - slider < 0.3: safe — guaranteed +0.1 training multiplier
 * - slider 0.3-0.7: medium — +0.2 gain, 10% chance of -0.05 regression
 * - slider > 0.7: risky — +0.4 gain, 30% chance of -0.1 regression
 *
 * Uses SeededRNG for deterministic outcome resolution.
 *
 * NO Three.js or rendering dependencies.
 */

import { nextEntityId } from '../runtime/IdGenerator.js';
import { EventBus } from '../runtime/EventBus.js';
import { getGlobalRNG } from '../runtime/SeededRNG.js';

/** @enum {string} */
export const TrainingStatus = {
    ACTIVE: 'ACTIVE',
    COMPLETED: 'COMPLETED',
    CANCELLED: 'CANCELLED'
};

/** @enum {string} */
export const TrainingEvents = {
    TRAINING_STARTED: 'TRAINING_STARTED',
    TRAINING_COMPLETED: 'TRAINING_COMPLETED',
    TRAINING_CANCELLED: 'TRAINING_CANCELLED'
};

/** Default ticks to complete a training session */
export const TRAINING_DURATION = 150;

/**
 * @typedef {Object} TrainingSession
 * @property {number} id - Deterministic ID from IdGenerator
 * @property {string} unitId - Unit being trained
 * @property {string} featureId - Feature being trained (canonical ID)
 * @property {string} playerId - Owner player ID
 * @property {number} currentLevel - Current training multiplier at session start
 * @property {number} outcomeSlider - Risk slider (0 = safe, 1 = risky)
 * @property {number} progress - Current progress ticks
 * @property {number} totalTicks - Total ticks needed for completion
 * @property {string} status - One of TrainingStatus
 */

/**
 * @typedef {Object} TrainingOutcome
 * @property {number} gain - The actual training multiplier change (+/-)
 * @property {boolean} regressed - True if outcome was a regression
 */

/**
 * Calculate the training outcome based on slider position.
 * Uses SeededRNG for deterministic regression rolls.
 *
 * @param {number} outcomeSlider - 0 to 1
 * @returns {TrainingOutcome}
 */
export function calculateOutcome(outcomeSlider) {
    const rng = getGlobalRNG();

    if (outcomeSlider < 0.3) {
        // Safe: guaranteed +0.1
        return { gain: 0.1, regressed: false };
    } else if (outcomeSlider <= 0.7) {
        // Medium: +0.2 gain, 10% chance of -0.05 regression
        const roll = rng.next();
        if (roll < 0.1) {
            return { gain: -0.05, regressed: true };
        }
        return { gain: 0.2, regressed: false };
    } else {
        // Risky: +0.4 gain, 30% chance of -0.1 regression
        const roll = rng.next();
        if (roll < 0.3) {
            return { gain: -0.1, regressed: true };
        }
        return { gain: 0.4, regressed: false };
    }
}

export class TrainingManager {
    /**
     * @param {EventBus} eventBus - EventBus instance for emitting events
     */
    constructor(eventBus) {
        /** @type {EventBus} */
        this._eventBus = eventBus;

        /** @type {Map<number, TrainingSession>} */
        this._sessions = new Map();
    }

    /**
     * Start a new training session
     * @param {Object} data
     * @param {string} data.unitId - Unit being trained
     * @param {string} data.featureId - Feature to train (canonical ID)
     * @param {string} data.playerId - Owner player ID
     * @param {number} [data.currentLevel=1.0] - Current training multiplier
     * @param {number} [data.outcomeSlider=0] - Risk slider (0-1)
     * @param {number} [data.totalTicks] - Override total ticks (default 150)
     * @returns {TrainingSession} The created session
     */
    startTraining(data) {
        const totalTicks = data.totalTicks ?? TRAINING_DURATION;

        const session = {
            id: nextEntityId(),
            unitId: data.unitId,
            featureId: data.featureId,
            playerId: data.playerId,
            currentLevel: data.currentLevel ?? 1.0,
            outcomeSlider: data.outcomeSlider ?? 0,
            progress: 0,
            totalTicks,
            status: TrainingStatus.ACTIVE
        };

        this._sessions.set(session.id, session);
        this._eventBus.emit(TrainingEvents.TRAINING_STARTED, { session });
        return session;
    }

    /**
     * Get a session by ID
     * @param {number} id
     * @returns {TrainingSession|undefined}
     */
    getSession(id) {
        return this._sessions.get(id);
    }

    /**
     * Get all active sessions for a player
     * @param {string} playerId
     * @returns {TrainingSession[]}
     */
    getActiveSessions(playerId) {
        const result = [];
        for (const session of this._sessions.values()) {
            if (session.playerId === playerId && session.status === TrainingStatus.ACTIVE) {
                result.push(session);
            }
        }
        return result;
    }

    /**
     * Cancel an active training session
     * @param {number} id
     * @returns {boolean} True if session was found and cancelled
     */
    cancelTraining(id) {
        const session = this._sessions.get(id);
        if (!session || session.status !== TrainingStatus.ACTIVE) {
            return false;
        }
        session.status = TrainingStatus.CANCELLED;
        this._eventBus.emit(TrainingEvents.TRAINING_CANCELLED, { session });
        return true;
    }

    /**
     * Tick: advance all active sessions by 1 progress tick.
     * Completes sessions that reach totalTicks and calculates outcome.
     * @param {number} currentTick
     */
    tick(currentTick) {
        for (const session of this._sessions.values()) {
            if (session.status !== TrainingStatus.ACTIVE) continue;

            session.progress += 1;

            if (session.progress >= session.totalTicks) {
                session.status = TrainingStatus.COMPLETED;
                const outcome = calculateOutcome(session.outcomeSlider);
                this._eventBus.emit(TrainingEvents.TRAINING_COMPLETED, {
                    session,
                    outcome
                });
            }
        }
    }

    /**
     * Serialize all sessions to a plain object
     * @returns {Object}
     */
    serialize() {
        const sessions = [];
        for (const session of this._sessions.values()) {
            sessions.push({ ...session });
        }
        return { sessions };
    }

    /**
     * Restore from serialized data
     * @param {Object} data
     * @param {EventBus} eventBus
     * @returns {TrainingManager}
     */
    static deserialize(data, eventBus) {
        const manager = new TrainingManager(eventBus);
        if (data && data.sessions) {
            for (const session of data.sessions) {
                manager._sessions.set(session.id, { ...session });
            }
        }
        return manager;
    }
}
