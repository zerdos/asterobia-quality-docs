/**
 * GoalManager - Event-driven need/goal creation and lifecycle
 *
 * Creates, tracks, and resolves goals for the GRFDTRDPU pipeline.
 * Goals represent player needs (e.g. "need SUBSURFACE_SCAN unlocked").
 * Deduplicates same type+target within a cooldown window.
 *
 * NO Three.js or rendering dependencies.
 */

import { nextEntityId } from '../runtime/IdGenerator.js';
import { EventBus } from '../runtime/EventBus.js';

/** @enum {string} */
export const GoalStatus = {
    ACTIVE: 'ACTIVE',
    COMPLETED: 'COMPLETED',
    CANCELLED: 'CANCELLED'
};

/** @enum {string} */
export const GoalEvents = {
    GOAL_CREATED: 'GOAL_CREATED',
    GOAL_COMPLETED: 'GOAL_COMPLETED',
    GOAL_CANCELLED: 'GOAL_CANCELLED'
};

/**
 * @typedef {Object} Goal
 * @property {number} id - Deterministic ID from IdGenerator
 * @property {string} type - Goal type (e.g. 'UNLOCK_FEATURE', 'EXTEND_FEATURE')
 * @property {number} priority - Priority (higher = more urgent)
 * @property {string} playerId - Owner player ID
 * @property {string} targetFeatureId - Target canonical feature ID
 * @property {string} status - One of GoalStatus
 * @property {number} createdAtTick - Tick when goal was created
 * @property {number} cooldownTicks - Dedup cooldown window (default 600)
 */

export class GoalManager {
    /**
     * @param {EventBus} eventBus - EventBus instance for emitting events
     */
    constructor(eventBus) {
        /** @type {EventBus} */
        this._eventBus = eventBus;

        /** @type {Map<number, Goal>} */
        this._goals = new Map();
    }

    /**
     * Create a new goal. Deduplicates same type+target within cooldown window.
     * @param {Object} data
     * @param {string} data.type - Goal type
     * @param {number} data.priority - Priority
     * @param {string} data.playerId - Owner player ID
     * @param {string} data.targetFeatureId - Target canonical feature ID
     * @param {number} data.currentTick - Current simulation tick
     * @param {number} [data.cooldownTicks=600] - Dedup cooldown window
     * @returns {Goal|null} The created goal, or null if deduplicated
     */
    createGoal(data) {
        const cooldownTicks = data.cooldownTicks ?? 600;

        // Dedup: check if same type+target exists within cooldown window
        for (const goal of this._goals.values()) {
            if (
                goal.type === data.type &&
                goal.targetFeatureId === data.targetFeatureId &&
                goal.playerId === data.playerId &&
                goal.status === GoalStatus.ACTIVE &&
                (data.currentTick - goal.createdAtTick) < cooldownTicks
            ) {
                return null;
            }
        }

        const goal = {
            id: nextEntityId(),
            type: data.type,
            priority: data.priority,
            playerId: data.playerId,
            targetFeatureId: data.targetFeatureId,
            status: GoalStatus.ACTIVE,
            createdAtTick: data.currentTick,
            cooldownTicks
        };

        this._goals.set(goal.id, goal);
        this._eventBus.emit(GoalEvents.GOAL_CREATED, { goal });
        return goal;
    }

    /**
     * Get a goal by ID
     * @param {number} id
     * @returns {Goal|undefined}
     */
    getGoal(id) {
        return this._goals.get(id);
    }

    /**
     * Get all active goals for a player
     * @param {string} playerId
     * @returns {Goal[]}
     */
    getActiveGoals(playerId) {
        const result = [];
        for (const goal of this._goals.values()) {
            if (goal.playerId === playerId && goal.status === GoalStatus.ACTIVE) {
                result.push(goal);
            }
        }
        return result;
    }

    /**
     * Mark a goal as completed
     * @param {number} id
     * @returns {boolean} True if goal was found and completed
     */
    completeGoal(id) {
        const goal = this._goals.get(id);
        if (!goal || goal.status !== GoalStatus.ACTIVE) {
            return false;
        }
        goal.status = GoalStatus.COMPLETED;
        this._eventBus.emit(GoalEvents.GOAL_COMPLETED, { goal });
        return true;
    }

    /**
     * Cancel a goal
     * @param {number} id
     * @returns {boolean} True if goal was found and cancelled
     */
    cancelGoal(id) {
        const goal = this._goals.get(id);
        if (!goal || goal.status !== GoalStatus.ACTIVE) {
            return false;
        }
        goal.status = GoalStatus.CANCELLED;
        this._eventBus.emit(GoalEvents.GOAL_CANCELLED, { goal });
        return true;
    }

    /**
     * Tick: no-op for now (future: auto-expire, priority decay, etc.)
     * @param {number} currentTick
     */
    tick(currentTick) {
        // Reserved for future auto-expiration or priority adjustments
    }

    /**
     * Serialize all goals to a plain object
     * @returns {Object}
     */
    serialize() {
        const goals = [];
        for (const goal of this._goals.values()) {
            goals.push({ ...goal });
        }
        return { goals };
    }

    /**
     * Restore from serialized data
     * @param {Object} data
     * @param {EventBus} eventBus
     * @returns {GoalManager}
     */
    static deserialize(data, eventBus) {
        const manager = new GoalManager(eventBus);
        if (data && data.goals) {
            for (const goal of data.goals) {
                manager._goals.set(goal.id, { ...goal });
            }
        }
        return manager;
    }
}
