/**
 * IdGenerator - Deterministic entity ID generation for SimCore.
 *
 * R003: All entity IDs must be deterministic integers from a per-sim counter.
 * No Date.now(), Math.random(), or crypto.randomUUID() for authority-state IDs.
 *
 * Usage:
 *   import { nextEntityId, resetEntityIdCounter } from './IdGenerator.js';
 *   const id = nextEntityId(); // Returns 1, 2, 3, ...
 *
 * For multiplayer/replay: call resetEntityIdCounter() on sim reset.
 */

let _entityIdCounter = 0;

export function nextEntityId(): number {
    return ++_entityIdCounter;
}

export function peekEntityId(): number {
    return _entityIdCounter;
}

export function resetEntityIdCounter(): void {
    _entityIdCounter = 0;
}

export function setEntityIdCounter(value: number): void {
    if (!Number.isInteger(value) || value < 0) {
        throw new Error(`Invalid entity ID counter value: ${value}`);
    }
    _entityIdCounter = value;
}
