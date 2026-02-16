/**
 * SimCore Systems Module
 *
 * Contains game systems that process entities each tick.
 * NO Three.js or rendering code allowed here.
 *
 * Current systems:
 * - GoalManager: Event-driven need/goal creation and lifecycle
 * - ResearchManager: Feature unlock (INVENT) and extension (EXTEND) progression
 * - TrainingManager: Unit/feature training with risk/reward slider
 * - DesignManager: Blueprint CRUD and allocation validation
 * - ProductionManager: Build queue per producer unit
 *
 * Future contents:
 * - CombatSystem: Damage resolution, disable, capture
 * - EconomySystem: Energy pool, Materia conversion
 * - TimelineSystem: Command -> Action execution
 * - MovementSystem: Position updates (engine-agnostic)
 */

export {
    GoalManager,
    GoalStatus,
    GoalEvents
} from './GoalManager.js';

export {
    ResearchManager,
    ResearchJobType,
    ResearchJobStatus,
    ResearchEvents,
    RESEARCH_DURATIONS
} from './ResearchManager.js';

export {
    TrainingManager,
    TrainingStatus,
    TrainingEvents,
    TRAINING_DURATION,
    calculateOutcome
} from './TrainingManager.js';

export {
    DesignManager,
    DesignEvents
} from './DesignManager.js';

export {
    ProductionManager,
    ProductionJobStatus,
    ProductionEvents
} from './ProductionManager.js';

export const SYSTEMS_VERSION = '0.4.0';

/**
 * Base class for all systems (optional pattern)
 * Systems process entities each tick without owning state.
 */
export class BaseSystem {
    constructor(name) {
        this.name = name;
        this.enabled = true;
    }

    /**
     * Called each simulation tick
     * @param {number} dt - Delta time in seconds
     * @param {Object} context - Shared context (store, entities, etc.)
     */
    update(dt, context) {
        // Override in subclass
    }

    /**
     * Enable this system
     */
    enable() {
        this.enabled = true;
    }

    /**
     * Disable this system
     */
    disable() {
        this.enabled = false;
    }
}
