/**
 * Asterobia UI Components barrel export.
 * Import this file to register all custom elements.
 */

// Base
export { BaseComponent } from './base/base-component.js';
export { loadTheme } from './base/theme-loader.js';

// Game components
export { UnitInfoPanel } from './game/unit-info-panel.js';
export { CommandQueueList } from './game/command-queue-list.js';
export { CommandQueueBar } from './game/command-queue-bar.js';
export { ResourceBar } from './game/resource-bar.js';

// Menu components
export { LobbyBrowser } from './menus/lobby-browser.js';

// Design components
export { DesignScreen } from './design/design-screen.js';
export { TrainingScreen } from './design/training-screen.js';

// HUD
export { MainHud, HudVisibility } from './hud/main-hud.js';

// Multiplayer
export { PlayerList } from './multiplayer/player-list.js';
export { NetworkStats } from './multiplayer/network-stats.js';
