/**
 * WreckState - Unit wreck transition utilities
 *
 * When a unit is destroyed, it transitions to a "wreck" — disabled,
 * immobile, with no active commands. The wreck remains on the map
 * for salvage/amortization purposes.
 *
 * NO Three.js or rendering dependencies.
 */

/**
 * Transition a unit into wreck state
 *
 * Sets disabled, clears movement and commands, zeroes speed.
 *
 * @param {import('../domain/UnitModel.js').UnitModel} unitModel
 */
export function transitionToWreck(unitModel) {
    unitModel.disabled = true;
    unitModel.health = 0;
    unitModel.currentSpeed = 0;
    unitModel.speed = 0;
    unitModel.isFollowingPath = false;
    unitModel.clearCommands();
}

/**
 * Check if a unit is a wreck
 *
 * @param {import('../domain/UnitModel.js').UnitModel} unitModel
 * @returns {boolean}
 */
export function isWreck(unitModel) {
    return unitModel.disabled && unitModel.health <= 0;
}
