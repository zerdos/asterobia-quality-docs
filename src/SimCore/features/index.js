/**
 * SimCore Features Module
 *
 * Feature modules implement the per-tick logic for each feature
 * a unit type can have. Each module is lane-exclusive (see FEATURE_LANES).
 *
 * NO Three.js or rendering dependencies allowed here.
 */

export { MoveRollModule, MOVE_ROLL_ID, MOVE_ROLL_LANE } from './modules/MOVE_ROLL.js';
export { SubsurfaceScanModule, SUBSURFACE_SCAN_ID, SUBSURFACE_SCAN_LANE } from './modules/SUBSURFACE_SCAN.js';
export { MateraMiningModule, MATERA_MINING_ID, MATERA_MINING_LANE } from './modules/MATERA_MINING.js';
export { MateraTransportModule, MATERA_TRANSPORT_ID, MATERA_TRANSPORT_LANE, TransportState } from './modules/MATERA_TRANSPORT.js';
export { WpnShootModule, WPN_SHOOT_ID, WPN_SHOOT_LANE } from './modules/WPN_SHOOT.js';
export { OpticalVisionModule, OPTICAL_VISION_ID, OPTICAL_VISION_LANE } from './modules/OPTICAL_VISION.js';
export { ShieldPassiveModule, SHIELD_PASSIVE_ID, SHIELD_PASSIVE_LANE } from './modules/SHIELD_PASSIVE.js';
export { ResearchModule, RESEARCH_ID, RESEARCH_LANE } from './modules/RESEARCH.js';
export { DesignModule, DESIGN_ID, DESIGN_LANE } from './modules/DESIGN.js';
export { ProduceRepairModule, PRODUCE_REPAIR_ID, PRODUCE_REPAIR_LANE } from './modules/PRODUCE_REPAIR.js';
