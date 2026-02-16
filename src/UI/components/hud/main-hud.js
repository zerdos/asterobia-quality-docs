/**
 * <ast-main-hud> - Root HUD shell that arranges all game UI panels.
 *
 * Glassmorphic grid layout wrapping existing components:
 *   - Top-left:     <ast-resource-bar>
 *   - Bottom-left:  <ast-unit-info-panel>
 *   - Bottom-center:<ast-command-queue-list>
 *   - Top-right:    <ast-player-list> + <ast-network-stats> (multiplayer only)
 *
 * Toggle visibility with H key. Responds to `ast-hud:toggle` events.
 *
 * Usage:
 *   const hud = document.createElement('ast-main-hud');
 *   hud.multiplayerEnabled = true;
 *   document.body.appendChild(hud);
 */
import { BaseComponent } from '../base/base-component.js';

/** @enum {string} */
export const HudVisibility = {
    VISIBLE: 'VISIBLE',
    HIDDEN: 'HIDDEN'
};

export class MainHud extends BaseComponent {
    constructor() {
        super();
        this._visibility = HudVisibility.VISIBLE;
        this._multiplayerEnabled = false;
        this._boundKeyHandler = this._onKeyDown.bind(this);
    }

    /** @param {boolean} enabled */
    set multiplayerEnabled(enabled) {
        this._multiplayerEnabled = !!enabled;
        this.render();
    }

    /** @returns {boolean} */
    get multiplayerEnabled() {
        return this._multiplayerEnabled;
    }

    /** @returns {string} */
    get visibility() {
        return this._visibility;
    }

    connectedCallback() {
        super.connectedCallback();
        document.addEventListener('keydown', this._boundKeyHandler);
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this._boundKeyHandler);
    }

    /** Toggle HUD visibility */
    toggle() {
        this._visibility = this._visibility === HudVisibility.VISIBLE
            ? HudVisibility.HIDDEN
            : HudVisibility.VISIBLE;
        this.render();
    }

    /** Show the HUD */
    show() {
        if (this._visibility !== HudVisibility.VISIBLE) {
            this._visibility = HudVisibility.VISIBLE;
            this.render();
        }
    }

    /** Hide the HUD */
    hide() {
        if (this._visibility !== HudVisibility.HIDDEN) {
            this._visibility = HudVisibility.HIDDEN;
            this.render();
        }
    }

    /** @private */
    _onKeyDown(e) {
        if (e.key === 'h' || e.key === 'H') {
            // Don't toggle if typing in an input
            const tag = e.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            this.toggle();
        }
    }

    styles() {
        return `
            :host {
                display: block;
                position: fixed;
                top: 0; left: 0; right: 0; bottom: 0;
                pointer-events: none;
                z-index: 100;
                font-family: var(--ast-font-sans, system-ui, sans-serif);
            }
            .hud-grid {
                display: grid;
                grid-template-columns: auto 1fr auto;
                grid-template-rows: auto 1fr auto;
                width: 100%;
                height: 100%;
                padding: var(--ast-space-md, 12px);
                box-sizing: border-box;
                gap: var(--ast-space-sm, 8px);
            }
            .top-left {
                grid-column: 1;
                grid-row: 1;
                pointer-events: auto;
            }
            .top-right {
                grid-column: 3;
                grid-row: 1;
                display: flex;
                flex-direction: column;
                gap: var(--ast-space-sm, 8px);
                align-items: flex-end;
                pointer-events: auto;
            }
            .bottom-left {
                grid-column: 1;
                grid-row: 3;
                pointer-events: auto;
            }
            .bottom-center {
                grid-column: 2;
                grid-row: 3;
                display: flex;
                justify-content: center;
                pointer-events: auto;
            }
            .hidden { display: none; }

            /* Responsive: stack bottom panels on small screens */
            @media (max-width: 768px) {
                .hud-grid {
                    grid-template-columns: 1fr;
                    grid-template-rows: auto 1fr auto;
                    padding: var(--ast-space-sm, 8px);
                }
                .top-left { grid-column: 1; grid-row: 1; }
                .top-right { grid-column: 1; grid-row: 1; flex-direction: row; justify-content: flex-end; }
                .bottom-left { grid-column: 1; grid-row: 3; }
                .bottom-center { grid-column: 1; grid-row: 3; }
            }
        `;
    }

    template() {
        return `<div class="hud-grid" data-ref="grid">
            <div class="top-left" data-ref="top-left">
                <slot name="resource-bar"></slot>
            </div>
            <div class="top-right" data-ref="top-right">
                <slot name="player-list"></slot>
                <slot name="network-stats"></slot>
            </div>
            <div class="bottom-left" data-ref="bottom-left">
                <slot name="unit-info"></slot>
            </div>
            <div class="bottom-center" data-ref="bottom-center">
                <slot name="command-queue"></slot>
            </div>
        </div>`;
    }

    afterRender() {
        const grid = this.shadowRoot.querySelector('[data-ref="grid"]');
        if (!grid) return;

        if (this._visibility === HudVisibility.HIDDEN) {
            grid.classList.add('hidden');
        } else {
            grid.classList.remove('hidden');
        }

        // Hide multiplayer slots when not enabled
        const topRight = this.shadowRoot.querySelector('[data-ref="top-right"]');
        if (topRight) {
            if (this._multiplayerEnabled) {
                topRight.classList.remove('hidden');
            } else {
                topRight.classList.add('hidden');
            }
        }
    }
}

if (typeof customElements !== 'undefined') {
    customElements.define('ast-main-hud', MainHud);
}
