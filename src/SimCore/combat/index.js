/**
 * SimCore Combat Module
 *
 * Target acquisition, damage calculation, and wreck state management.
 * NO Three.js or rendering dependencies allowed here.
 */

export { findTarget } from './TargetAcquisition.js';
export { calculateDamage, applyDamage } from './DamageModel.js';
export { transitionToWreck, isWreck } from './WreckState.js';
