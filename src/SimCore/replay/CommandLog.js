/**
 * CommandLog - Records commands with tick stamps for replay.
 *
 * Captures the full command stream during a game session so it can be
 * replayed deterministically. Each entry pairs a tick number with the
 * command that was issued at that tick.
 *
 * JSON-serializable for persistence and network transfer.
 * NO Math.random() — purely data storage.
 */

export class CommandLog {
    constructor() {
        /** @type {{ tick: number, command: Object }[]} */
        this._entries = [];
    }

    /**
     * Record a command at a given tick.
     * @param {number} tick - Simulation tick when this command was issued
     * @param {Object} command - The command object (type + payload)
     */
    record(tick, command) {
        this._entries.push({
            tick,
            command: { ...command }
        });
    }

    /**
     * Get all recorded entries.
     * @returns {{ tick: number, command: Object }[]}
     */
    getEntries() {
        return this._entries;
    }

    /**
     * Get entries for a specific tick.
     * @param {number} tick
     * @returns {{ tick: number, command: Object }[]}
     */
    getEntriesForTick(tick) {
        return this._entries.filter(e => e.tick === tick);
    }

    /**
     * Get the maximum tick recorded.
     * @returns {number} -1 if empty
     */
    getMaxTick() {
        if (this._entries.length === 0) return -1;
        return this._entries.reduce((max, e) => Math.max(max, e.tick), -1);
    }

    /**
     * Clear all entries.
     */
    clear() {
        this._entries = [];
    }

    /**
     * Get the number of recorded entries.
     * @returns {number}
     */
    size() {
        return this._entries.length;
    }

    /**
     * Serialize to a plain JSON object.
     * @returns {{ version: number, entries: { tick: number, command: Object }[] }}
     */
    serialize() {
        return {
            version: 1,
            entries: this._entries.map(e => ({
                tick: e.tick,
                command: { ...e.command }
            }))
        };
    }

    /**
     * Deserialize from a plain JSON object.
     * @param {{ version: number, entries: { tick: number, command: Object }[] }} data
     * @returns {CommandLog}
     */
    static deserialize(data) {
        const log = new CommandLog();
        if (data && Array.isArray(data.entries)) {
            for (const entry of data.entries) {
                log.record(entry.tick, entry.command);
            }
        }
        return log;
    }
}
