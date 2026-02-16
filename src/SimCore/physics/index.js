/**
 * SimCore Physics Module
 *
 * Terrain queries, slope physics, and movement state management.
 * NO Three.js or rendering dependencies allowed here.
 */

export { TerrainQuery, MockTerrainQuery } from './TerrainQuery.js';

export {
    SLOPE_BANDS,
    getSlopeBand,
    getSlopeSpeedMultiplier,
    canTraverse,
    getSlopeEffect
} from './SlopePhysics.js';

export {
    MOVEMENT_STATES,
    MovementStateMachine
} from './MovementStateMachine.js';
