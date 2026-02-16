/**
 * ReplayPlayer - Plays back a CommandLog at variable speed.
 *
 * Feeds commands from a CommandLog into a CommandQueue at the correct tick,
 * allowing deterministic replay of recorded game sessions.
 *
 * Supports variable playback speed (0.5x, 1x, 2x, 4x) and seeking.
 * NO Math.random() — relies on CommandQueue for deterministic processing.
 */

export class ReplayPlayer {
    /**
     * @param {import('./CommandLog.js').CommandLog} commandLog - The recorded command log
     * @param {import('../runtime/CommandQueue.js').CommandQueue} commandQueue - Target queue to feed commands into
     */
    constructor(commandLog, commandQueue) {
        this._log = commandLog;
        this._queue = commandQueue;
        this._currentTick = 0;
        this._playing = false;
        this._speed = 1;
    }

    /**
     * Start playback from the beginning.
     */
    start() {
        this._currentTick = 0;
        this._playing = true;
    }

    /**
     * Pause playback.
     */
    pause() {
        this._playing = false;
    }

    /**
     * Resume playback from current position.
     */
    resume() {
        this._playing = true;
    }

    /**
     * Seek to a specific tick. Resets to that tick position.
     * Does NOT re-enqueue past commands — caller is responsible
     * for resetting sim state before seeking.
     * @param {number} tick
     */
    seekToTick(tick) {
        this._currentTick = Math.max(0, tick);
    }

    /**
     * Set playback speed multiplier.
     * @param {number} multiplier - Speed (0.5, 1, 2, 4)
     */
    setSpeed(multiplier) {
        this._speed = multiplier;
    }

    /**
     * Get current playback speed.
     * @returns {number}
     */
    getSpeed() {
        return this._speed;
    }

    /**
     * Advance replay by one tick step. Enqueues any commands
     * scheduled for the current tick into the command queue.
     *
     * Call this from the SimLoop on each tick.
     * @returns {{ tick: number, commandsEnqueued: number, done: boolean }}
     */
    tick() {
        if (!this._playing) {
            return { tick: this._currentTick, commandsEnqueued: 0, done: false };
        }

        const entries = this._log.getEntriesForTick(this._currentTick);
        let commandsEnqueued = 0;

        for (const entry of entries) {
            this._queue.enqueue(entry.command, this._currentTick);
            commandsEnqueued++;
        }

        this._currentTick++;

        const maxTick = this._log.getMaxTick();
        const done = maxTick >= 0 && this._currentTick > maxTick;

        if (done) {
            this._playing = false;
        }

        return { tick: this._currentTick - 1, commandsEnqueued, done };
    }

    /**
     * Check if currently playing.
     * @returns {boolean}
     */
    isPlaying() {
        return this._playing;
    }

    /**
     * Get the current tick position.
     * @returns {number}
     */
    getCurrentTick() {
        return this._currentTick;
    }

    /**
     * Get total ticks in the recording.
     * @returns {number}
     */
    getTotalTicks() {
        return this._log.getMaxTick() + 1;
    }
}
