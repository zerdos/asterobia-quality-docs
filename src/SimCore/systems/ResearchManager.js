/**
 * ResearchManager - Feature unlock and extension progression
 *
 * Manages research jobs in the GRFDTRDPU pipeline.
 * Two job types:
 * - INVENT: 200 ticks to unlock a LOCKED feature
 * - EXTEND: 100 ticks to increase a feature's extension level
 *
 * Progress increments by 1 per tick while a researcher unit is assigned.
 * On completion, emits events for downstream systems to react.
 *
 * NO Three.js or rendering dependencies.
 */

import { nextEntityId } from '../runtime/IdGenerator.js';
import { EventBus } from '../runtime/EventBus.js';

/** @enum {string} */
export const ResearchJobType = {
    INVENT: 'INVENT',
    EXTEND: 'EXTEND'
};

/** @enum {string} */
export const ResearchJobStatus = {
    ACTIVE: 'ACTIVE',
    COMPLETED: 'COMPLETED',
    CANCELLED: 'CANCELLED'
};

/** @enum {string} */
export const ResearchEvents = {
    RESEARCH_STARTED: 'RESEARCH_STARTED',
    RESEARCH_COMPLETED: 'RESEARCH_COMPLETED',
    RESEARCH_CANCELLED: 'RESEARCH_CANCELLED'
};

/** Default tick durations per job type */
export const RESEARCH_DURATIONS = {
    [ResearchJobType.INVENT]: 200,
    [ResearchJobType.EXTEND]: 100
};

/**
 * @typedef {Object} ResearchJob
 * @property {number} id - Deterministic ID from IdGenerator
 * @property {string} type - One of ResearchJobType (INVENT or EXTEND)
 * @property {string} featureId - Target canonical feature ID
 * @property {string} playerId - Owner player ID
 * @property {string} researcherId - Unit ID of the researcher
 * @property {number} progress - Current progress ticks
 * @property {number} totalTicks - Total ticks needed for completion
 * @property {string} status - One of ResearchJobStatus
 */

export class ResearchManager {
    /**
     * @param {EventBus} eventBus - EventBus instance for emitting events
     */
    constructor(eventBus) {
        /** @type {EventBus} */
        this._eventBus = eventBus;

        /** @type {Map<number, ResearchJob>} */
        this._jobs = new Map();
    }

    /**
     * Start a new research job
     * @param {Object} data
     * @param {string} data.type - INVENT or EXTEND
     * @param {string} data.featureId - Target canonical feature ID
     * @param {string} data.playerId - Owner player ID
     * @param {string} data.researcherId - Unit ID of the researcher
     * @param {number} [data.totalTicks] - Override total ticks (defaults per type)
     * @returns {ResearchJob} The created job
     */
    startJob(data) {
        const totalTicks = data.totalTicks ?? RESEARCH_DURATIONS[data.type] ?? 200;

        const job = {
            id: nextEntityId(),
            type: data.type,
            featureId: data.featureId,
            playerId: data.playerId,
            researcherId: data.researcherId,
            progress: 0,
            totalTicks,
            status: ResearchJobStatus.ACTIVE
        };

        this._jobs.set(job.id, job);
        this._eventBus.emit(ResearchEvents.RESEARCH_STARTED, { job });
        return job;
    }

    /**
     * Get a job by ID
     * @param {number} id
     * @returns {ResearchJob|undefined}
     */
    getJob(id) {
        return this._jobs.get(id);
    }

    /**
     * Get all active jobs for a player
     * @param {string} playerId
     * @returns {ResearchJob[]}
     */
    getActiveJobs(playerId) {
        const result = [];
        for (const job of this._jobs.values()) {
            if (job.playerId === playerId && job.status === ResearchJobStatus.ACTIVE) {
                result.push(job);
            }
        }
        return result;
    }

    /**
     * Cancel an active job
     * @param {number} id
     * @returns {boolean} True if job was found and cancelled
     */
    cancelJob(id) {
        const job = this._jobs.get(id);
        if (!job || job.status !== ResearchJobStatus.ACTIVE) {
            return false;
        }
        job.status = ResearchJobStatus.CANCELLED;
        this._eventBus.emit(ResearchEvents.RESEARCH_CANCELLED, { job });
        return true;
    }

    /**
     * Tick: advance all active jobs by scaled progress.
     * Completes jobs that reach totalTicks.
     * @param {number} currentTick - Current simulation tick
     * @param {Object<string, number>} [throughputMap] - researcherId → throughput multiplier (default 1.0)
     */
    tick(currentTick, throughputMap) {
        for (const job of this._jobs.values()) {
            if (job.status !== ResearchJobStatus.ACTIVE) continue;

            const multiplier = throughputMap?.[job.researcherId] ?? 1;
            job.progress += multiplier;

            if (job.progress >= job.totalTicks) {
                job.status = ResearchJobStatus.COMPLETED;
                this._eventBus.emit(ResearchEvents.RESEARCH_COMPLETED, { job });
            }
        }
    }

    /**
     * Serialize all jobs to a plain object
     * @returns {Object}
     */
    serialize() {
        const jobs = [];
        for (const job of this._jobs.values()) {
            jobs.push({ ...job });
        }
        return { jobs };
    }

    /**
     * Restore from serialized data
     * @param {Object} data
     * @param {EventBus} eventBus
     * @returns {ResearchManager}
     */
    static deserialize(data, eventBus) {
        const manager = new ResearchManager(eventBus);
        if (data && data.jobs) {
            for (const job of data.jobs) {
                manager._jobs.set(job.id, { ...job });
            }
        }
        return manager;
    }
}
