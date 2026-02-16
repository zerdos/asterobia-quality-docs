/**
 * ProductionManager - Unit production build queue
 *
 * Manages per-producer-unit build queues in the GRFDTRDPU pipeline.
 * Jobs progress by 1 tick each call to tick(). On completion,
 * emits UNIT_PRODUCED for downstream unit spawning.
 *
 * NO Three.js or rendering dependencies.
 * NO Math.random() — uses deterministic IdGenerator.
 */

import { nextEntityId } from '../runtime/IdGenerator.js';
import { EventBus } from '../runtime/EventBus.js';

/** @enum {string} */
export const ProductionJobStatus = {
    QUEUED: 'QUEUED',
    ACTIVE: 'ACTIVE',
    COMPLETED: 'COMPLETED',
    CANCELLED: 'CANCELLED'
};

/** @enum {string} */
export const ProductionEvents = {
    PRODUCTION_STARTED: 'PRODUCTION_STARTED',
    PRODUCTION_COMPLETED: 'PRODUCTION_COMPLETED',
    PRODUCTION_CANCELLED: 'PRODUCTION_CANCELLED'
};

/** Base ticks multiplied by designPct/100 */
const BASE_PRODUCTION_TICKS = 10;

/**
 * @typedef {Object} ProductionJob
 * @property {number} id - Deterministic ID
 * @property {string} blueprintId - TypeBlueprint ID being produced
 * @property {string} producerId - Unit ID of the producer
 * @property {string} playerId - Owner player ID
 * @property {number} progress - Current progress ticks
 * @property {number} totalTicks - Total ticks for completion
 * @property {string} status - One of ProductionJobStatus
 */

export class ProductionManager {
    /**
     * @param {EventBus} eventBus - EventBus instance for emitting events
     */
    constructor(eventBus) {
        /** @type {EventBus} */
        this._eventBus = eventBus;

        /** @type {Map<number, ProductionJob>} */
        this._jobs = new Map();

        /** @type {Map<string, number[]>} producerId → [jobId, ...] */
        this._queues = new Map();
    }

    /**
     * Calculate production cost in ticks based on blueprint designPct
     * @param {number} designPct - Blueprint's designPct value
     * @returns {number} Total ticks needed
     */
    calculateCost(designPct) {
        const pct = designPct ?? 100;
        return Math.max(1, Math.round(pct / 100 * BASE_PRODUCTION_TICKS));
    }

    /**
     * Start production of a unit from a blueprint
     * @param {string} producerId - Unit ID of the producer
     * @param {string} blueprintId - TypeBlueprint ID to produce
     * @param {string} playerId - Owner player ID
     * @param {Object} [options]
     * @param {number} [options.designPct=100] - Blueprint designPct for cost calculation
     * @param {number} [options.totalTicks] - Override total ticks
     * @returns {ProductionJob} The created job
     */
    startProduction(producerId, blueprintId, playerId, options = {}) {
        const totalTicks = options.totalTicks ?? this.calculateCost(options.designPct ?? 100);

        const job = {
            id: nextEntityId(),
            blueprintId,
            producerId,
            playerId,
            progress: 0,
            totalTicks,
            status: ProductionJobStatus.QUEUED
        };

        this._jobs.set(job.id, job);

        // Add to producer queue
        if (!this._queues.has(producerId)) {
            this._queues.set(producerId, []);
        }
        this._queues.get(producerId).push(job.id);

        // If this is the only job in queue, activate it
        const queue = this._queues.get(producerId);
        if (queue.length === 1) {
            job.status = ProductionJobStatus.ACTIVE;
        }

        this._eventBus.emit(ProductionEvents.PRODUCTION_STARTED, { job: { ...job } });

        return job;
    }

    /**
     * Advance all active production jobs by scaled progress.
     * @param {number} currentTick - Current simulation tick
     * @param {Object<string, number>} [throughputMap] - producerId → throughput multiplier (default 1.0)
     * @returns {ProductionJob[]} Jobs that completed this tick
     */
    tick(currentTick, throughputMap) {
        const completed = [];

        for (const [producerId, queue] of this._queues.entries()) {
            if (queue.length === 0) continue;

            const jobId = queue[0];
            const job = this._jobs.get(jobId);
            if (!job || job.status !== ProductionJobStatus.ACTIVE) {
                // Activate the front of the queue if it's QUEUED
                if (job && job.status === ProductionJobStatus.QUEUED) {
                    job.status = ProductionJobStatus.ACTIVE;
                }
                if (!job) continue;
            }

            const multiplier = throughputMap?.[producerId] ?? 1;
            job.progress += multiplier;

            if (job.progress >= job.totalTicks) {
                job.status = ProductionJobStatus.COMPLETED;
                queue.shift();
                completed.push(job);

                this._eventBus.emit(ProductionEvents.PRODUCTION_COMPLETED, {
                    job: { ...job },
                    blueprintId: job.blueprintId,
                    producerId: job.producerId,
                    playerId: job.playerId,
                    tick: currentTick
                });

                // Activate next job in queue if any
                if (queue.length > 0) {
                    const nextJob = this._jobs.get(queue[0]);
                    if (nextJob && nextJob.status === ProductionJobStatus.QUEUED) {
                        nextJob.status = ProductionJobStatus.ACTIVE;
                    }
                }
            }
        }

        return completed;
    }

    /**
     * Cancel a production job
     * @param {number} jobId
     * @returns {boolean} true if cancelled
     */
    cancelProduction(jobId) {
        const job = this._jobs.get(jobId);
        if (!job) return false;
        if (job.status === ProductionJobStatus.COMPLETED || job.status === ProductionJobStatus.CANCELLED) {
            return false;
        }

        const wasActive = job.status === ProductionJobStatus.ACTIVE;
        job.status = ProductionJobStatus.CANCELLED;

        // Remove from producer queue
        const queue = this._queues.get(job.producerId);
        if (queue) {
            const idx = queue.indexOf(jobId);
            if (idx >= 0) {
                queue.splice(idx, 1);

                // If cancelled job was active, activate next in queue
                if (wasActive && queue.length > 0) {
                    const nextJob = this._jobs.get(queue[0]);
                    if (nextJob && nextJob.status === ProductionJobStatus.QUEUED) {
                        nextJob.status = ProductionJobStatus.ACTIVE;
                    }
                }
            }
        }

        this._eventBus.emit(ProductionEvents.PRODUCTION_CANCELLED, { job: { ...job } });

        return true;
    }

    /**
     * Get the production queue for a producer unit
     * @param {string} producerId
     * @returns {ProductionJob[]}
     */
    getQueue(producerId) {
        const queue = this._queues.get(producerId) || [];
        return queue.map(id => this._jobs.get(id)).filter(Boolean);
    }

    /**
     * Get all active/queued jobs for a player
     * @param {string} playerId
     * @returns {ProductionJob[]}
     */
    getActiveJobs(playerId) {
        const results = [];
        for (const job of this._jobs.values()) {
            if (job.playerId === playerId &&
                (job.status === ProductionJobStatus.ACTIVE || job.status === ProductionJobStatus.QUEUED)) {
                results.push(job);
            }
        }
        return results;
    }

    /**
     * Get a job by ID
     * @param {number} jobId
     * @returns {ProductionJob|undefined}
     */
    getJob(jobId) {
        return this._jobs.get(jobId);
    }

    /**
     * Serialize all jobs and queues
     * @returns {Object}
     */
    serialize() {
        const jobs = [];
        for (const job of this._jobs.values()) {
            jobs.push({ ...job });
        }
        const queues = {};
        for (const [producerId, queue] of this._queues.entries()) {
            queues[producerId] = [...queue];
        }
        return { jobs, queues };
    }

    /**
     * Restore a ProductionManager from serialized data
     * @param {Object} data
     * @param {EventBus} eventBus
     * @returns {ProductionManager}
     */
    static deserialize(data, eventBus) {
        const manager = new ProductionManager(eventBus);
        for (const j of data.jobs) {
            manager._jobs.set(j.id, { ...j });
        }
        for (const [producerId, queue] of Object.entries(data.queues)) {
            manager._queues.set(producerId, [...queue]);
        }
        return manager;
    }
}
