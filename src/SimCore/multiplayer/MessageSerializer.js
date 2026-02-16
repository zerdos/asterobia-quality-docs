/**
 * MessageSerializer - Encode/decode multiplayer messages to/from JSON.
 * Validates on encode; handles malformed input gracefully on decode.
 */
import { validateMessage } from './MessageTypes.js';

/**
 * Encode a message to a JSON string. Validates before encoding.
 * @param {Object} message
 * @returns {string|null} JSON string, or null if validation fails
 */
export function encode(message) {
    const result = validateMessage(message);
    if (!result.valid) {
        console.warn('[MessageSerializer] encode failed:', result.errors);
        return null;
    }
    return JSON.stringify(message);
}

/**
 * Decode a JSON string to a message object. Returns null for malformed input.
 * @param {string} jsonString
 * @returns {Object|null}
 */
export function decode(jsonString) {
    if (typeof jsonString !== 'string') {
        console.warn('[MessageSerializer] decode: input is not a string');
        return null;
    }
    let parsed;
    try {
        parsed = JSON.parse(jsonString);
    } catch (e) {
        console.warn('[MessageSerializer] decode: invalid JSON');
        return null;
    }
    const result = validateMessage(parsed);
    if (!result.valid) {
        console.warn('[MessageSerializer] decode: invalid message:', result.errors);
        return null;
    }
    return parsed;
}
